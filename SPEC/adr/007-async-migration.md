# ADR-007：全量异步化数据库访问，按域分批迁移

- 状态：Accepted
- 日期：2026-11-18

## Context（背景）

目标架构要求后端技术栈与 `~/Code/du_yi/python-framework` 同构。framework 的数据层是**全异步**的：`core/database.py` 用 `create_async_engine` + `asyncpg` 驱动 + `async_sessionmaker(class_=AsyncSession)`，`get_db` 是 `async def` 生成器，Session 的 `begin / commit / rollback / close` 全部 `await`；配置也按 `CommonSettings / WebSettings / DBSettings / LogSettings` 拆组。

v1（`~/Code/fuel_records`，只读对照）则是**纯同步栈**：`database.py` 用同步 `create_engine` + `sessionmaker`，`get_db` 是普通生成器；`services/record_service.py` 里 `recalculate_consumption(db: Session, ...)` 是同步函数，事务靠显式 `db.commit()`（在新增/删除记录后各调一次）。全仓搜不到任何 `async def` / `await`。

如果 v2 直接照搬 v1 的同步代码，会有两个问题：一是在 FastAPI 的 async 端点里做阻塞式数据库 IO 会占住事件循环，损害并发能力；二是本次重构的学习目标是"学会 framework 的知识"，照搬同步栈学不到异步 Session、异步事务、异步依赖注入这套写法。

但"一次性把内核 + 三域 + 认证全改成异步"改动面太大：任何一处漏 `await`、Session 泄漏、事务边界错位，都会淹没在海量 diff 里难以定位，也不符合"一步步学会"的节奏。

阶段一已经为此埋好地基：`fuel-core` 的 pyproject 声明了 `asyncpg` 与 `sqlalchemy[asyncio]` 依赖，根 pytest 配置设了 `asyncio_mode = "auto"`，并有异步 demo 测试通过。异步的基础设施已备，业务代码尚未迁移。

## Decision（决策）

我们决定**全量异步化，但按域分批迁移**：

1. **技术选型**：`create_async_engine` + `asyncpg` 驱动 + `AsyncSession`；`get_db` 实现为 `async def` 生成器，所有数据库 IO 走 `await`。
2. **迁移顺序**：内核（`fuel-core` 的数据库层）→ fuel 域 → expense 域 → auth 域。顺序遵循"底层先行、依赖者优先"——内核提供 Session/事务基础设施，业务域才能依次迁上来。
3. **分批验收**：每一批必须做到"测试绿、能跑通"才进入下一批；每批的改动范围控制在一个域，出问题能快速定位与回滚。
4. **批内顺序**：每批先迁数据层（model / 数据库访问），再迁路由与 service。
5. **过渡期规则**：迁移期间允许同步代码与异步代码短暂共存，但**新写的数据库访问一律异步**，不新增同步 DB 调用。

## Consequences（后果）

**好处**

- 与 framework 同构：数据层写法、配置分组、依赖注入方式与参考实现一致，学习收益最大化。
- 并发能力：数据库 IO 期间让出事件循环，不阻塞其他请求。
- 分批可验证：每一步独立验收、独立回滚，问题定位在单个域内，避免"一次性大爆炸"。
- 学到完整画像：异步 Session 生命周期、异步事务边界、异步依赖注入的收尾逻辑都能逐项练到（对应知识点 #11 依赖注入、#17 长短事务）。

**代价（必须正视）**

- **迁移期同步异步混用**：两种 Session 会短暂共存，需要明确哪些路径已迁、哪些未迁，避免把同步 Session 误传进异步函数。
- **异步 ORM 特有坑**：懒加载在异步下需要显式 `selectinload` / `joinedload`（否则 `MissingGreenlet`）；Session 不能在 `await` 之后跨任务使用；漏写 `await` 会静默产生 coroutine 而未真正执行查询——这些都要在分批验收时专门检查。
- **事务边界重新设计**：v1 在 `recalculate_consumption` 前后各 `db.commit()` 的逐条提交模式，要改为异步下的单事务批量更新（对应知识点 #17：对比逐条 commit 与单事务批量 update 的 SQL 条数与耗时），并遵守"事务内无网络 IO / 无流式等待"。
- **测试调整**：从同步 TestClient 调用调整到 async 模式；fixture 的 Session 生命周期、回滚与清理都要适配异步生成器。
- **调试难度**：异步栈的异常堆栈和上下文切换比同步栈难读，需要配合日志与 `contextvars` 串联请求（对应批 2/3 的 request_id 与 stdout JSON 日志）。

## Alternatives（备选方案与否决理由）

**备选 A：保持同步栈**（照搬 v1 的 `create_engine` + 同步 Session）
- 否决：与 framework 不同构，学不到目标知识；在 async 端点里阻塞事件循环，损害并发能力。

**备选 B：一次性全量异步**（内核 + 三域 + 认证一次改完）
- 否决：改动面过大，漏 `await`、Session 泄漏、事务边界错误会淹没在海量 diff 里；违背"一步步学会"的节奏，出问题难以定位和回滚。

**备选 C：混合策略——只把热点路径改异步，其余保持同步**
- 否决：半异步栈让 Session 管理和事务边界更复杂（同一请求里两种 Session 共存），且学不到 framework 的完整异步画像，与学习目标冲突。

---

## 关联决策

- ADR-006：模块化单体 + 三域包边界（部署与包结构层面的决策）。
- `SPEC/LEARNING.md` §3 批次计划：批 2 配置拆组（含 DBSettings）、批 3 中间件与 deps、批 6 基线迁移，以及批 7/8/9 的三域迁移——本决策的分批顺序与这些批次一一对应。
