# LEARNING — 重构学习路线与进度

> **本文件是本次重构"计划 + 进度"的唯一真相来源。**
> 新会话 / 未来的自己：先读 §0「接力提示」，再读 §4「进度」，即可恢复全部上下文，不需要翻聊天记录。

---

## 0. 接力提示（新会话必读）

**项目**：`/Users/zp/Code/fuel_records_v2` —— 摩托车油耗 + 个人记账 + 文档展示 App 的 v2 重构。

**目标**：参照 `~/Code/du_yi/python-framework` 的工程架构与风格重构后端，同时借这个项目把 27 个 Web 后端知识点真正练会（目标是"学会 framework 里的知识"，不是尽快上线）。

**三个基准事实**：
- `~/Code/du_yi/python-framework` —— 参考实现，**只读**。
- `~/Code/fuel_records` —— v1 线上版本，**只读**，作为业务语义与数据结构的对照。
- 本仓库 —— 重构建在这里，从零搭建。

**分工（2026-12-03 更新）**：
- 阶段一（目录搭建）：已完成，用户手动实现，AI 只讲"目的→命令→机制→自检→常见错法"。
- 阶段二（前端重构）：已完成，AI 实现（含 MSW mock）。
- 阶段三（后端重构）：批 0–6 由用户手动 + AI 讲解；**自批 7 第 1 步起改为 AI 全权代写、按步推进、不再逐步询问，直至上线部署**（详见 §5）。

**下一步是什么**：见 §4 末尾的「当前这一步」。

---

## 1. 三阶段

| 阶段 | 内容 | 谁动手 | 产出 |
|---|---|---|---|
| 一 | 目录搭建（uv workspace + 五个包 + 最小可运行服务） | 用户 | 能 import、能起服务、测试绿的骨架 |
| 二 | 前端重构（九宫格首页 + 路由 + 类型契约 + MSW mock） | AI | 不依赖后端的可跑前端 |
| 三 | 后端重构（6 批 + 三域迁移 + 联调 + 交付） | 用户 | 与 framework 同构的生产级后端 |

---

## 2. 知识点 → 落点 → 验收

状态标记：`待学` / `进行中` / `已完成`。

> **编号补录说明（2026-11-18）**：原"27 个知识点"表中，**#9 与 #10 从未写入表格**，但批次表一直引用这两个编号。本次处理：#10 依批 5 的内容（信封 / OpenAPI / Swagger）补定义为「统一响应信封」，补入 B 组；#9 原始含义无从考证，**从批次表引用中移除，编号保留空缺，不臆造内容**。当前实际定义 26 条。

### A. 工程地基（阶段一）

| # | 知识点 | 落点 | 怎么练 | 验收 | 状态 |
|---|---|---|---|---|---|
| 1 | uv 管依赖 + monorepo | Step 1–3 | 亲手建 workspace、`uv add` 声明依赖、制造违规 import | 违规 import 报 `ModuleNotFoundError` | 已完成（机制在临时副本实测并讲透；用户决定不在本仓复跑） |
| 2 | ASGI 服务器 vs 应用 | Step 5 `main.py` | 讲清 worker = 进程、共享 listen fd、模块级变量每进程一份 | 能说出"一个 socket、N 个进程抢连接" | 已完成（概念已讲透；多进程实测按用户决定跳过） |

**第 1 点的理解锚点**（2026-11-13 实测确认）：

- `dependencies` 是**购物清单**，`.venv` 是**冰箱**，`sys.path` 是冰箱的**分层格**，`sys.meta_path` 决定**先看谁**。能不能 import，只看冰箱里有没有；清单只决定买什么。
- `uv add` 不往 `sys.path` 塞任何东西：它改 pyproject + 改 lock + 把文件放进 `.venv/lib/.../site-packages/`；而"site-packages 在 sys.path 上"是解释器启动时 `site` 模块干的。
- 查找顺序（真实）：`meta_path` → `_virtualenv._Finder` → `BuiltinImporter`（C 内置模块，不查 sys.path）→ `FrozenImporter`（冻结模块，不查 sys.path）→ `PathFinder` 沿 `sys.path`：`''`（运行时 cwd）→ `PYTHONPATH` → 标准库目录 → `.venv/site-packages` → `.pth` 追加目录。
- editable 安装 = 把源码目录挂到 `sys.path` 上（`packages/*/src`、`apps/api` 出现在 sys.path 尾部），所以改代码立即生效；`apps/api` 整层在 sys.path 也是 `tests` 同名冲突的根源。
- **共享 venv（`uv sync --all-packages`）里所有成员都在，越界 import 必然成功**——本地全绿不代表合规。`uv run --package X` 只保证"够用"，**不裁剪**环境；只有 `uv sync --package X` 做 exact 同步会裁掉多余包。所以 CI 的边界闸门必须写成 `uv sync --package X && uv run --package X python -c "import X"`。

### B. 契约与配置（批 1–2）

| # | 知识点 | 落点 | 怎么练 | 验收 | 状态 |
|---|---|---|---|---|---|
| 3 | pydantic | 建 `schema/` | 一个模型三用途：入参校验 / `response_model` 裁剪 / OpenAPI schema | 去掉 `response_model` 后多出字段能观察到泄露 | 待学 |
| 4 | pydantic-settings | 批 2 | 拆 `Common/Web/DB/Log` 四组 + `env_prefix`（framework 口径；JWT 密钥归 Web 组），环境变量名不变 | 现有 `.env` 不改仍能启动 | 已完成（2026-11-20，commit `6ae8d86`：四组 + JWT 用 `validation_alias="JWT_SECRET"` 绕开 WEB_ 前缀，现有 .env 一行不改可读；7 变量映射自检通过） |
| 5 | OpenAPI | 批 5（未做，延后） | 读 `/openapi.json`；体验"中间件改响应体、文档不同步" | 能指出 framework `core/openapi.py` 为何要 monkey-patch | 待学（2026-11-30 批 5 收口时核实：本批只做信封链路，未做 OpenAPI 定制；/openapi.json 当前是 FastAPI 默认 schema，与信封后的响应体不同步。用户决定留待后续批次） |
| 6 | Swagger | 批 5（未做，延后） | `/docs` 与 `/redoc` 渲染同一份 schema；生产关闭 | 生产环境 `docs_url=None` 生效 | 待学（2026-11-30 批 5 收口时核实：main.py 未配 docs_url，/docs /redoc 当前均 200 开放，生产关闭未做。用户决定留待后续批次） |
| 10 | 统一响应信封 | 批 5 | 后端中间件把成功响应包成 `{code, data, message}`；前端在 `client.ts` 加 axios 拦截器统一拆包还原裸数据 | 能解释"中间件改了响应体、OpenAPI schema 为何不同步"，且前端 `api.ts` 解包点无需逐个改 | 已完成（2026-11-30，批 5：后端 response.py 信封中间件 + handler 的 exception_handled 标记放行错误响应；前端 client.ts 共享工厂 createApiClient + 三领域 api 全改用，18 处解包点未动。实测后端 9 passed/前端 74 passed。注：验收里"OpenAPI schema 不同步"的解释已理解，但 schema 层面对齐未做——见知识点 5，留待后续） |

### C. 数据层（批 6 + 域迁移）

| # | 知识点 | 落点 | 怎么练 | 验收 | 状态 |
|---|---|---|---|---|---|
| 7 | 模型→建表→迁移 | 批 6 | 迁 v1 表结构；故意制造"重命名"看 autogenerate 生成 drop+create | 能识别并手改危险迁移 | 已完成（2026-12-03，批 6：建 `Base(DeclarativeBase)` + ID/Timestamp Mixin、alembic 异步 env.py、空基线 `3541a9e1917a`、Makefile 三目标，`make db-migrate` 已在 test 库实测。危险迁移识别在 `/tmp/alembic_rename_demo` 隔离演示：模型 `title→headline` 被 autogenerate 误判为 `add_column + drop_column`（SQLite 有数据时直接失败，PG 会丢数据），手改 `op.alter_column(... new_column_name="headline")` 后重跑数据保留。注：本批只做数据层地基，v1 表结构由批 7–9 建、数据由批 10 迁） |
| 8 | SQL 注入 | 记账统计 | 把 `ROLLUP` 统计改成 f-string 拼列名（漏洞），再改回绑定 | 能说清"值走绑定、标识符走白名单" | 已完成（2026-12-03，批 8：v1 的 `GROUP BY ROLLUP(...)+to_char格式串` 被有意弃用——`domain_expense/service/stats.py` 用 ORM 属性列 + Python 分桶，列名不来自用户输入；`group_by` 走 `Literal` 类型 + router 正则白名单 + service 自检三层，`/expenses/stats?group_by=month; DROP TABLE expenses` 实测 422；分类名/备注筛选全部由 SQLAlchemy 参数绑定。同时理解 v1 ROLLUP 会产生汇总行导致前端三级展开父级双算，改为纯叶子分组） |
| 17 | 长短事务 | `recalculate_consumption` | 逐条 commit vs 单事务批量 update，对比 SQL 条数与耗时 | 事务内无网络 IO / 无流式等待 | 已完成（2026-12-03，`apps/api/scripts/benchmark_recalculate.py` 在 test 库实测 8 条记录：短事务 8 次 commit / 8 条 UPDATE / 9.483s，单事务 1 次 commit / 8 条 UPDATE / 4.964s，往返 8→1、耗时比 1.91x。结论：SQL 条数不变，省的是事务边界与网络往返；生产 `recalculate_consumption` 保持单事务 flush，事务内只查库、不做网络 IO） |

### D. 请求生命周期（批 2–3）

| # | 知识点 | 落点 | 怎么练 | 验收 | 状态 |
|---|---|---|---|---|---|
| 11 | 依赖注入 | 批 3 `core/deps.py` | `get_db` 被两处共用只执行一次（打印 session id） | 生成器依赖的收尾在响应后执行 | 已完成（2026-11-25，commit `113e437`/`6b410f7`：建 deps.py 骨架 + get_timing_probe 实测 yield 时序，输出顺序 [依赖准备]→[路由函数]→[依赖收尾] 验证收尾在响应发出前；"两处共用只执行一次"因无真实 DB 依赖未实测） |
| 12 | Lifespan | 批 3 | 把"启动跑迁移"移出 lifespan | 冷启动耗时下降 | 已完成（2026-11-25，commit `85ec00f`：lifespan 瘦身为 yield 空壳、无启动期迁移，print 移除（ASGI 服务器自带启动日志、framework lifespan 只做实事）；本仓 lifespan 原本就无迁移，故"移出"是保持而非改动） |
| 13 | 中间件 | 批 3 | 手写 request_id；故意把鉴权塞进中间件看它拿不到已处理异常 | 能列出"该放/不该放中间件"的清单 | 进行中（2026-11-25，commit `6bfa2f8`：process_time + logging 两中间件接入，request_id 用 ContextVar + logger.bind 打通；"鉴权放中间件"实验待做） |
| 14 | loguru + stdout | 批 2 + 批 3 | 改 stdout JSON、`contextvars` 带 request_id | 容器日志里能按 request_id 串起一次请求 | 已完成（2026-11-25，commit `6bfa2f8`：批 2 log.py 双环境输出 + ContextVar 定义，批 3 中间件 bind request_id；实测 /health 两条日志带同一 uuid，端到端串链验收达成） |

### E. 质量与安全

| # | 知识点 | 落点 | 怎么练 | 验收 | 状态 |
|---|---|---|---|---|---|
| 15 | 异常统一处理 | 批 4 | 异常继承树 + 错误码表 + 全局 handler | 500 只回"服务器内部错误"，detail 只进日志 | 已完成（2026-11-27，批 4 六步：BusinessException 基类 + ERROR_MAP/PROTOCOL_ERROR_MAP + MRO 查表 handler + 三类注册 + 端到端测试。实测业务 404/400、协议 404、未预期 500 响应体均为裸 `{detail}`；500 只回固定消息、内部细节 secret123 仅进日志不进响应；pytest 5 passed） |
| 16 | pytest 分档 | Step 6–7 + 批 1 | 三档 `unit/integration/e2e` + `smoke` marker（framework 口径），现有 2 用例归位 | 每档能说清"依赖多少真实世界" | 已完成（2026-11-18，commit `c972733`：三档目录 + 2 用例归位 + smoke 声明与打标；`pytest -m smoke` 与 `--strict-markers` 均验证通过） |
| 19 | 密码 hash + 盐 | 用户域 | 复用 bcrypt，观察同密码两次 hash 不同 | 能解释彩虹表与撞库 | 已完成（2026-12-03，批 9：`fuel_core/security.py` 用 `bcrypt.gensalt(rounds=12)`，盐嵌进哈希串；实测同密码两次哈希不同且都能 verify。注册只存 hashed_password，出参不泄露） |
| 20 | JWT 防篡改 | 用户域 | 手改 payload 一位、试 `alg=none` | 能说清 payload 不是加密、算法必须锁死 | 已完成（2026-12-03，批 9：`generate_access_token` 用 HS256 + UTC exp/iat；`decode_access_token` 显式 `algorithms=[HS256]` 白名单，`get_current_user` 再校验 type/sub。实测改 token 末位与 `alg=none` 伪造均 401；同时确认默认密钥长度 >=32 字节，消除 PyJWT 弱密钥告警） |

### F. 延伸能力（收尾，加分项）

| # | 知识点 | 落点 | 怎么练 | 状态 |
|---|---|---|---|---|
| 18 | 云存储直连上传 | 文档域附件 | Supabase signed upload URL，前端直传、后端只落 key | 待学 |
| 21 | 模板引擎 | 月度油耗报告 | jinja2 渲染文本报告 | 待学 |
| 22 | 断点调试 | 排查实战 | AI 故意埋异步 bug（SSE 里持 session），用户按"日志→最小复现→断点"抓出 | 待学 |
| 23 | 异步生成器→SSE/WS | CSV 导入进度 | SSE 推送导入进度，处理客户端断开与代理缓冲 | 待学 |

### G. 交付与元技能

| # | 知识点 | 落点 | 怎么练 | 状态 |
|---|---|---|---|---|
| 24 | CI/CD | 批 11 + 收尾 | PR 测试门禁、tag 与 `version_code` 一致性校验、`--frozen` 构建 | 已完成（2026-12-03，`.github/workflows/ci.yml` 三 job：`uv sync --all-packages --frozen` + pytest；`npm ci --legacy-peer-deps` + lint/test/build；tag 触发 `check_version.py` 校验 tag/package.json/`v2_release.sql`。另有 `fly-deploy.yml` 在 push main 时远端构建部署。正反例实测 v2.0.0 通过、v1.1.8 退出码 1） |
| 25 | k8s | 走读 | 读 framework `k8s/` helm chart（Deployment/Service/Ingress/HPA/探针），**不实操** | 待学 |
| 26 | 换 Flask/Django | 对照实验 | 用 Flask 重写 `/health` 20 行，逐项对照 FastAPI 等价物 | 待学 |
| 27 | 陌生 API + AI | 全程 | 每引入新库示范"查文档→最小示例→真跑验证"，用户照做 | 进行中 |

---

## 3. 批次计划（阶段三）

| 批 | 内容 | 行为变更 | 主知识点 |
|---|---|---|---|
| 0 | 决策留痕：ADR-006（模块化单体 + 三域包）、ADR-007（全量异步化分批迁移） | 无 | — |
| 1 | 按 framework 风格**建立分层骨架**（`api/core/exception/model/schema/service` 空目录 + `__init__.py`，内容留待后续批次填充）+ tests 分档（`unit/integration/e2e` 三档 + `smoke` marker，现有 2 用例归位） | 无 | 16 |
| 2 | 配置拆组（framework 四组 `Common/Web/DB/Log` + `env_prefix`，JWT 密钥归 Web）+ loguru 走 stdout JSON；**新库连接串与双库策略（prod + test，header 统一 `X-Database`）** | 无 | 4、14 |
| 3 | 中间件（request_id 注入 + 注册框架，**完成知识点 14 端到端**）+ `core/deps.py` 依赖注入（**假 session 占位**，真 engine 留批 6）+ lifespan 改为装配位（**"迁移移出"措辞作废**——本仓 lifespan 从无迁移） | 无 | 11、12、13、2、14 |
| 4 | 业务异常树 + 错误码表 + 全局 handler（先不动响应信封） | 小 | 15 |
| 5 | 统一响应信封（后端中间件 + 前端拦截器拆包）+ OpenAPI 定制 + 生产关 docs（**与前端同批上线**） | 大 | 5、6、10 |
| 6 | 模型→建表→**基线迁移**（全新空库一次建表，不重放 v1 历史链）+ 迁移锁 | 无 | 7 |
| 7 | 域迁移·fuel（车辆 / 加油记录 / 统计 + `recalculate_consumption`） | 无 | 17 |
| 8 | 域迁移·expense（记账 / 分类树 / 六卡与统计口径 / 纯叶子 breakdown） | 无 | 8 |
| 9 | 域迁移·auth（登录 / 注册 / me）+ app/version | 无 | 19、20 |
| 10 | **历史数据迁移到新库**：导出旧库 → 按外键顺序导入（幂等 / 保留 id / 重置 sequence）→ 行数与金额对账 | 无 | 7、8、17 复练 |
| 11 | CI 测试门禁 + tag/`version_code` 一致性校验 + `--frozen` 构建 | 无 | 24 |
| 收尾 | 关 mock 联调、e2e、冒烟 | — | 16 |
| 加分菜单 | 用户按需点选，不占正式批次：18 云存储 / 21 模板引擎 / 22 断点调试 / 23 SSE / 25 k8s 走读 / 26 Flask 对照 | — | 各自 |

**排列原则**：先做"不改行为"的（0、1、2、4、6），再做"改行为"的（5 信封）。第 4 与第 5 批必须拆开——异常改状态码前端能用 axios 兜住，信封一改响应结构必须两端同一天上线。数据层地基（批 6）早于三域迁移，历史数据迁移（批 10）晚于三域迁移——**必须等 v2 表结构定稿才有地方导，又必须在关旧库、关 mock 之前完成**。request_id 放在批 3 而非批 2，因为它依赖中间件 + contextvars，而中间件在批 3 才建。

---

## 4. 进度

### 阶段一

- [x] Step 1 根项目：`uv init --bare` + `uv python pin 3.14`，根 pyproject 声明 `members` / dev 组 / pytest 配置（2026-11-12）
- [x] Step 2 五个包：四个库包 + `apps/api`；清理 uv 模板噪音（`[project.scripts]`、README、包级 .gitignore、`main()`）、删四个嵌套 `.git`、统一 hatchling、根 `git init`（2026-11-12）
- [x] Step 3 依赖声明：`uv add` 建立 `api → domain-* → fuel-core`；四包 `py.typed` 补齐（2026-11-13 验收：`domain-fuel` 树里只有 `fuel-core`；`api` 挂三个 domain + alembic + `fastapi[standard]`；`all ok`）
- [x] Step 4 最小代码打通 import 链：`fuel_core.__version__` + 三个 domain 的 `name`（2026-11-16，commit `1387e87`）
- [x] Step 5 装配层 `main.py`：`lifespan` + `create_app()` + `/health`；静态自检 routes 含 `/health`、version `2.0.0`（2026-11-16，commit `3c04da6`）
- [x] Step 6 测试骨架：`test_health.py`（TestClient + 四字段断言），`1 passed`（2026-11-16，commit `e837fd8`）
- [x] Step 7 pytest 配置：加 `asyncio_default_fixture_loop_scope = "function"` 消除警告；加 `test_async_demo.py` 验证 `auto` 模式，`2 passed`（2026-11-16）

**阶段一已完成并收口**（2026-11-16，commit `d52d39a`，工作区干净，`2 passed`）。骨架能 import、能装配 ASGI 应用、测试绿。两个可选实验（多进程 pid、单包边界）用户明确表示不做，已从待办移除。

**阶段一已完成并收口**；2026-11-17 用户批准进入阶段二。

### 阶段二（前端重构，AI 动手）

契约经多轮确认定稿（2026-11-17）：全新搭建非照搬；React 19 + TS 保留，新增 TanStack Query + Zustand + MSW；UI 用设计 token + CSS Modules（克制版，删毛玻璃/呼吸动效）；领域自治（fuel/expense/docs 各自 routes+layout+api+components，根路由只展开，oxlint 强制领域间禁止互 import）；九宫格首页三真六占位为唯一总入口；无底部导航、无 SmartFAB 浮框；设置独立页 `/settings` 顶栏齿轮进入；**预测引擎（SmartFAB/PredictionContext/engine/）与性能模式开关按用户要求整体删除**。

- [x] 第一步·骨架（2026-11-17）：复制 android 原生壳（75M→1.4M）+ 静态资源；建全部配置（package.json / vite 含别名+mock 开关 / tsconfig paths / .oxlintrc 领域隔离 / .env.development）；建 src 全目录（app / features 三域+首页+设置 / shared / store / styles / mocks / test）。验证：`npm run build` 通过、`npm run lint` 0 error、`npm test` 2 passed、`npm run dev` HTTP 200；并用故意违规 import 实测领域隔离 lint 生效（fuel→expense 被精确拦下）。
  - 注意：npm 装包用 `npm install --legacy-peer-deps`（npm 10.9.7 arborist 解析 msw peer 时报 `edgesOut` bug）；另补装 `@testing-library/dom@10.4.1`（被 legacy-peer-deps 跳过）。TS6 的 paths 值须 `./` 开头且不配 baseUrl。
  - 分支：登录页骨架阶段任意账号密码即入；各领域页为 `DomainPlaceholder` 占位；MSW handlers 为空，待域迁移填充。

- [x] fuel 域迁移·数据层 + 主页（2026-11-17）：`features/fuel` 建 types/api/hooks（TanStack Query：vehicles/records infinite/summary/timeline + mutations，queryKey 集中管理，invalidate 替代手写 Context 的 refresh）；MSW fixtures + handlers（内存态 CRUD）；FuelHome 占位替换为 VehicleBar/RecordForm/RecordList 三组件。核心闭环：加车→选车→加油→统计+记录→删除。验证 build/lint/test 全绿（5 tests）。v1 的编辑/下拉刷新暂未迁、FuelStats 统计页仍占位。
  - 坑：dev server 因 Vite 优化删 .vite/deps_temp 被沙箱拦（52 文件超阈值）而挂，mv 到 /tmp 后重启解决，非代码问题。

- [x] fuel 域迁移·编辑 + 统计页（2026-11-17）：① 编辑——RecordForm 支持 editing prop + 新建/更新分支，FuelHome 用 `key={editing?.id ?? 'new'}` 让表单重挂载灌数据（不用 useEffect 同步）；RecordList 加编辑按钮（Icon 新增 edit 线性图标）；切车自动放弃编辑。② 统计页——数据层扩 useMonthly + summary/timeline 加日期范围（range 进 queryKey，切时段自动重取）；MSW handlers 的 stats 端点改为从内存 records 实时按 vehicle_id/日期过滤计算（不再写死）；FuelStats 页含时段快捷 + 日期 + 4 卡片 + recharts 双轴趋势图 + 月度表，统计工具抽 statsUtils.ts。③ recharts 用 lazy 分包（FuelStats 独立 chunk 384KB，主 bundle 保持 429KB）。新增测试：statsUtils 5 + handler 过滤契约 4，共 14 tests。验证 build/lint（0 warning）/test 全绿。
  - 坑：React Compiler purity 规则禁止 render 期间 `new Date()` → 模块级常量算 TODAY；`lazy()` 不能和 routes 数组同文件（fast-refresh 警告）→ 抽到 lazyPages.tsx。

- [x] expense 域迁移（2026-11-17，用户授权"阶段二一次做完"）：数据层 types/api/hooks（记账 infinite 列表 + 分类树 + multi_summary + stats；同类 mutation 抽 `useExpenseMutation` 去重）；MSW fixtures（三级分类树 + 8 条记录）+ handlers（记账 CRUD、分类树递归增删——删除有子节点返回 400、stats 按 group_by 实时聚合，占比从记录算）。UI：ExpenseHome（3 摘要卡 + ExpenseForm 编辑/新建 + ExpenseList 按日分组）；CategoryPicker（面包屑+层级列表的三级级联，任意层级可为终点）；ExpenseCategories（树展开/重命名/加子分类/删除）；ExpenseStats（3 卡 + 一级分类占比饼图 + 月度柱状图，占比聚合到 l1，不做下钻/全屏）。recharts 懒加载，Vite 把两统计页共享的 recharts 抽成 CartesianChart chunk。
- [x] docs 域迁移：DocsHome = AppHeader + iframe 加载 `https://doc.zhangpan.online/`（v1 方案，文档是独立 Docusaurus 站，无本地业务）。三域 DomainPlaceholder 占位全部清零。
- [x] 下拉刷新（fuel + expense）：共享 `PullToRefresh` 组件（触屏顶部下拉超阈值触发，垂直手势为主避免与横滑冲突），onRefresh = `qc.invalidateQueries({ queryKey: <域>Keys.all })`。

**阶段二全部完成**（2026-11-17）。最终验证：build 通过（主 bundle 444KB，recharts 独立 chunk 353KB）；lint 0 warning/0 error；test 25 passed（7 文件：home 2 / fuel 8 / expense 15）；领域隔离 lint 复验生效（expense→fuel 被精确拦下）；dev server 全部新模块 HTTP 200。三域自治、MSW mock 全覆盖、无占位残留。剩余非阶段二事项：登录页仍是任意账号密码即入（接真实接口属阶段三联调）。

**阶段二补强·分类树三件事**（2026-11-17）：用户复核发现三个缺口，已全部修复——
- ① **入口**：分类管理/统计页此前只注册路由（`/expense/categories`、`/expense/stats`）却无任何入口。`ExpenseHome` 顶部加工具条两个 Link（纯文字，避免 emoji）。
- ② **搜索 + 频率记忆**（恢复 v1 功能）：新建 `categoryMemory.ts`（localStorage：`expense_last_category` + `expense_category_counts`，name 三元组做 key——v2 记录只存 name 不存 id）；`CategoryPicker` 加搜索框 + 最近 7 天 Top 8 常用 + 打开时回填上次分类；`ExpenseForm` 新建成功 +1、`ExpenseList` 删除 -1、编辑不计。面板加 mousedown 外部关闭与 touch stopPropagation（防误触 PullToRefresh）。
- ③ **三级上限双重校验**：共享常量 `MAX_CATEGORY_LEVEL=3`（`expenseUtils.ts`）；前端管理页 hide 三级节点的「+」按钮 + `openAdd` 防御；mock 接口 `POST /categories` 对 `parent.level>=3` 返回 400 + detail 文案；接口契约 §3.2 + 验收清单同步。
- 验证：test 36 passed（8 文件）/ lint 0 warning / build 通过（主 bundle 447KB）/ dev server 4 个改动模块 HTTP 200。

**阶段二补强·加油记录展示油价**（2026-11-18）：用户要求在加油记录里算出油价。排查发现 `unit_price` 本就是后端派生字段（mock POST 已按 `fuel_cost/fuel_volume` 算），缺的是列表没展示（v1 有、v2 重构漏掉）；另发现 mock PUT 编辑时不重算会显示旧值。修复：① `RecordList` 详情行加「油价 ¥x.xx/L」（照搬 v1 文案）；② mock PUT 在金额/油量变动时重算 `unit_price`（`volume>0` 才除，否则 null）；③ 契约 §2.1 + 验收清单同步；④ 新增 `recordHandlers.test.ts` 4 例（新建派生/改金额/改油量/除零）。验证：test 40 passed（9 文件）/ lint 0 warning / build 通过 / dev server 模块 200。未提交。

**阶段二补强·expense mock 持久化**（2026-11-18）：用户问"每天多条为何只显示一条"——实测接口返回与组件渲染都正确（同日多条正常显示），根因是 mock 状态纯内存、刷新/HMR 即回 fixture，而 fixture 恰好每天一条。用户选方案 1：加持久化。新建 `mocks/persist.ts`（key 前缀 `mock_v2_`、读写吞异常、Node 环境降级）；expense handler 启动时 `restoreStore()` 从 localStorage 恢复，6 个 mutation 后 `persist()` 写回，ID 从恢复数据续号，导出 `resetExpenseStore()`；脏数据形状不对回退 fixture。给 handler 测试加 beforeEach reset 防串数据，新增 `expensePersistence.test.ts` 6 例。契约 §3.2 标注此行为仅开发 mock。验证：test 46 passed（10 文件）/ lint 0 warning / build 通过 / dev server 模块 200。未提交。

**阶段二补强·记账明细显示时间**（2026-11-18）：用户问"记账记录里怎么没有时间"——排查确认 `expense_date` 已存完整 ISO 时分、表单也有时间输入框，是 v2 重构时明细行漏渲染（v1 有第三行「HH:mm · 备注」）。修复：`expenseUtils.ts` 新增纯函数 `timePartOf()`（不足 16 位回退 00:00，兼容旧数据）；`ExpenseList` 明细行第二行改为「时间 · 备注」；CSS `.note`→`.meta` + `.time` 等宽数字。新增 `expenseUtils.test.ts` 3 例 + `ExpenseList.test.tsx` 1 例（实测 DOM 渲染）。验证：test 50 passed（11 文件）/ lint 0 warning / build 通过（主 bundle 448KB）/ dev server 3 模块 200。未提交。

**阶段二补强·支出统计页重构 + 六卡联动**（2026-11-18）：用户反馈 v1 统计页操作麻烦、看不懂，要求优化。拍板四项：时间口径"自然周期 + 自定义两者都要"、分类图"只留排行条"、整套一起做、六卡可点进统计并统计对应区间。
- `expenseUtils.ts` 新增同源纯函数：`summaryPeriodRange(key,today)`（六卡口径 §3.3，含月末 clamp/跨年）、`previousRange`（环比）、`inferGroupBy`（≤31天 day / ≤180天 week / 其余 month）——六卡数字、跳转区间、统计页预设三者共用一份口径。
- `ExpenseSummaryCards` 六卡改 `<Link to="/expense/stats?period=key">` + 角标提示；测试补 MemoryRouter + 跳转断言。
- `ExpenseStats` 重写为结论式：URL 参数解析（period 优先 / start&end 自定义 / 默认当月）、预设+可展开自定义日期（CustomRangeForm 用 key 重挂载规避 effect sync 的 lint 警告）、一句话结论（总支出+环比+最大分类）、三卡口径小字、分类排行条替代饼图、趋势粒度自适应；多请求一个上一周期算环比。
- mock `group_by=week` 原是坏分支（等同 day），修为周一起点 `periodOf()`（对齐 fuel 域），补测试。
- 契约 §3.3 补前端交互约定（period/start/end URL 参数、口径同源、week 周一起点、自适应粒度），验收清单 +2 条。
- 验证：test 61 passed（12 文件）/ lint 0 warning / build 通过（ExpenseStats chunk 42KB→26KB）/ dev server 4 模块 200。未提交。

**阶段二补强·顶栏返回逻辑**（2026-11-18）：用户反馈"统计页返回跑首页""设置页没有返回键"。根因 `AppHeader` 返回写死 `navigate('/')` 且设置页隐藏返回箭头（阶段二设置从 Modal 改独立页的遗留）。修复：`handleBack()` 改为有上一页 `navigate(-1)`（key==='default' 即直接打开时回首页兜底）；设置页恢复返回按钮。新增 `AppHeader.test.tsx` 3 例。验证：test 64 passed（13 文件）/ lint 0 warning / build 通过 / 冒烟 200。未提交。

**阶段二补强·统计页周期选择器分组**（2026-11-18）：用户嫌"当年/当月/当周 六个小卡挤一行太丑"，三方案里选甲（分组两行）。`ExpenseStats.tsx` 把扁平 `PRESETS` 拆成 `NATURE_PRESETS`（当年/当月/当周）与 `ROLLING_PRESETS`（近一年/近一月/近一周）两组，各自带组标签、三列网格等宽排一行；合并的 PRESETS 仍供 URL 校验。"自定义"从方块按钮降为右对齐下划线文字链接（展开文案"收起自定义"，选中态高亮）。CSS 用 `.periodGroups/.periodGroup/.groupLabel/.periodRow/.customLink`。`ExpenseStats.test.tsx` 加 1 例验证两组标签 + 六按钮 + 自定义链接。纯样式/结构，不动数据与接口。验证：test 65 passed（13 文件）/ lint 0 warning / build 通过（ExpenseStats chunk 27KB）/ 冒烟 200。未提交。

**阶段二补强·自定义区间常驻**（2026-11-18）：用户要求自定义日期框一直展开、去掉展开/收起。`ExpenseStats.tsx` 删 `showCustom`/`isCustom` 状态与"自定义时间范围/收起"按钮，`CustomRangeForm` 无条件渲染，外层包 `.customRange`（带"自定义区间"标签 + 顶部分隔线）与两组周期对齐。CSS 删 `.customLink/.customActive`、`.dateRow` 去掉自身 margin。`ExpenseStats.test.tsx` 那条改为断言两个 date input 常驻、无自定义按钮。验证：test 65 passed（13 文件）/ lint 0 warning / build 通过 / 冒烟 200。未提交。

**阶段二补强·返回键退回上一次周期 bug**（2026-11-18）：用户反馈"统计页切周期后点返回回到了上一步而非上一页"。根因 `ExpenseStats` 的 `setSearchParams`（selectPreset / applyCustom）默认 push，每切一次周期就往历史栈压一条，`AppHeader` 的 `navigate(-1)` 就退回上一次周期。修复：两处加 `{ replace: true }`——筛选类 URL 变更属页面内状态、不应产生可后退历史；六卡 `<Link>` 带 period 进统计页那次正常 push 不受影响。`ExpenseStats.test.tsx` 加回归用例（模拟历史栈 [/expense, /expense/stats]，连切两周期后点返回断言回 /expense）。验证：test 66 passed（13 文件）/ lint 0 warning / build 通过 / 冒烟 200。未提交。

**阶段二补强·分类占比支持三级展开**（2026-11-18）：用户问"只能看一级，想看分类下的分类"。查证数据层本就够——`BreakdownItem` 带 l1/l2/l3、mock 按完整叶子路径返回，只是前端按 l1 合并了。三方案里用户选**内联展开 + 百分比占本级父类**。实现：① `expenseUtils.ts` 新增纯函数 `buildBreakdownTree(items,total)`——从叶子路径聚合三级树，父金额=子之和，percent=本级÷直接父级；② 新组件 `components/CategoryBreakdown.tsx` + CSS，递归 `RankRow` 用 useState 就地展开，缩进+层级线，`data-depth` 弱化二三级；③ `ExpenseStats` 的 `ranking` 换成 tree，「花得最多」取 `tree[0].amount`，删旧排行条 CSS。④ 契约 §3.3 写死 **纯叶子路径口径**：⚠️ 阶段三不可照搬 v1 的 `GROUP BY ROLLUP`（会多出汇总行致父级金额双算），要按最细分类 GROUP BY 或过滤汇总行。验证：test 73 passed（14 文件）/ lint 0 warning / build 通过（ExpenseStats 27.6KB）/ 冒烟 4 模块 200。未提交。

**阶段二补强·分类树换成真实后端快照**（2026-11-18）：用户要求把真实接口的所有分类爬下来放 mock。排查：分类接口 `GET /api/v1/expenses/categories` 需 Bearer token（401），token 须账号密码登录 `/api/v1/auth/login` 换取（.env 里 Supabase key 用不上），分类按 user_id 隔离；prod 与 test 库分类树一致。用户登录后抓到完整快照：**9 一级/24 二级/48 三级/81 节点，id 3~100 不连续，sort_order 全 0**。两决策点用户拍板：① 假账分类路径**映射到真实树**（金额/日期/备注不变）；② localStorage 快照 key 升级 `expense_store`→`expense_store_v2` 让旧数据自动作废。改动：`fixtures/expense.ts` 分类树换真实快照（脚本从接口 JSON 生成，避免手抄）、8 条假账路径重映射；handler STORE_KEY 升版；同步改 CategoryPicker.test（重名节点用 getAllByText+完整路径断言）、expenseHandlers.test（过滤用「日常消费」、三级校验 id=5、二级 id=4）、expensePersistence.test（KEY + sample）。契约 §3.2 记录数据源与抓取方式。验证：test 72 passed（14 文件，CategoryPicker 9→8 因真实树无"二级即终点"）/ lint 0 warning / build 通过 / 冒烟 2 模块 200。未提交。

### 阶段三

开工前必读 **`SPEC/FRONTEND_API_CONTRACT.md`**（2026-11-17 立，阶段三后端改造的依据）：前端已定稿的 23 个接口（认证 3 + 油耗 9 + 记账 10 + 更新 1）逐条列了方法/路径/入参/出参/前端源码位置，含 6 卡时间口径、5 条对接风险（multi_summary mock 写死、UserInfo 字段差异、统一信封联动、POST /vehicles 状态码、双库 header）与逐条验收清单。方向是**后端照文档改接口适配前端**。

- [x] **批 0 完成**（2026-11-18，commit `e906ae6`）：ADR-006（模块化单体 + 三域包边界）、ADR-007（全量异步化分批迁移）落档于 `SPEC/adr/`。批 0 前 `ec1ce96 STEP0` 已提交两份 SPEC 文档的批次重排决策。
- [x] **上线部署完成**（2026-12-03）：
  - v1 留存：在原仓库打 annotated tag `v1-legacy`（指向 `09324ab`）并推送 GitHub；v1 代码与数据仍可从该 tag 追溯。
  - 仓库替换：把 v2 工作树覆盖进原 `fuel_records` 仓库（保留 `.git`、`.env`、`secrets/` 与本机工具目录），暂存区与 v2 逐文件一致；提交 `bbf12ec`，GitHub 主分支内容变为 v2。
  - 部署：沿用旧 Fly app `fuel-records` 与域名 `fuel-records.fly.dev`，`flyctl deploy --remote-only` 成功（镜像 73MB，两台机器滚动更新）；生产密钥写入 DB_PG_URL / DB_PG_URL_TEST（v2 双库）、新 JWT_SECRET、SUPABASE_URL（APK 回源）。
  - 冒烟：`smoke_prod.py` 通过（`/health` 200、`/api/v1/app/version` 返回 2.0.0/20000、`/auth/me` 与错误登录均 401 裸 detail）。
  - APK：v2 前端用 v1 同一 keystore 构建签名（3.3MB），已上传旧 Supabase Storage 公共桶并验证 HTTP 200；新增 `/api/v1/app/apk` 流式代理。
  - 修复：发现统一响应信封中间件会把二进制 APK 当 JSON 拆包导致 500（`json.loads(b'PK...')`），改为只处理 `application/json` 响应；新增流式放行回归测试，两个仓库各 5 passed。
  - 已知限制：v2 前端仍未接入 `/app/version` 自动更新检查（契约 §4 已标注），APK 需手动安装；本次先保证下载通道可用。
- [x] **自动更新链路收口**（2026-12-04）：
  - 根因：v1 客户端的版本检查用原生 `fetch`，不带 `X-Database` 头；通用 `get_db` 默认 test 库，导致 `/api/v1/app/version` 返回「暂无可用版本」并回退旧 Supabase 的 1.1.x 记录，绝不弹更新。
  - 修复：新增 `get_release_db`（默认 prod，仅显式 `X-Database: test` 切测试库），`/app/version` 与 `/app/apk` 改用它；旧库删除不影响更新链路。
  - APK 入库：新增 `app_artifacts` 表（`b7c4e1a92d30` 迁移，bytea 存已签名包），`/app/apk` 直接从 v2 prod 库流式返回；`upload_apk.py` 改为显式 `DB_PG_URL` 的 UPSERT，移除 `SUPABASE_URL` 配置与回源代码。
  - 版本号：`frontend/android/version.properties` 补为 `versionCode=20000` / `versionName=2.0.0`，与前端包版本及 `app_versions` 记录一致；同 keystore 重签后二进制头 `PK\x03\x04` 与证书指纹不变。
  - 验证：后端 31 passed（含新增产物表测试）；`smoke_prod.py` 改为**不带 header** 调版本接口并校验 APK ZIP 头，确保模拟真实 v1 客户端。
- [x] **v2 前端接入自动更新检查**（2026-12-04）：补齐此前"v2 不查更新"的限制，保证后续发版用户仍会自动收到提示。
  - 服务层：`frontend/src/shared/api/upgrade.ts` 移植 v1 逻辑但**只走自家后端一条通道**（版本与 APK 都在 v2 prod 库，不再回退旧 Supabase）；`versionToCode` 折算、`checkUpdate` 判别联合（available/latest/error）严格区分"查成功无更新"与"查失败"，避免误报。
  - 全局调度：`UpdateProvider.tsx` + `updateContext.ts`（拆文件避开 Fast Refresh 警告），冷启动查一次、回前台且距上次 >5 分钟再查；`providers.tsx` 挂载，`UpgradeModal.tsx` 四态交互（确认/进度/安装/失败重试）复用 v1 的 `ApkInstaller` 原生插件（v2 Android 工程已含）。
  - 设置页：`SettingsPage.tsx` 把空壳"检查更新"接成真实 `triggerCheck()`，展示当前版本与反馈文案。
  - 验证：前端 lint 0 warning / test **85 passed**（新增 upgrade 服务 8 + 弹窗 3）/ build 通过；后端 31 passed；同 keystore 重签 APK（3.3MB，`versionCode=20000`，证书 SHA-256 指纹不变），上传 v2 prod 后线上下载 SHA-256 与本地**完全一致**，`smoke_prod.py` 通过。
- [x] **上线部署准备完成**（2026-12-03，部署策略由用户变更：保留旧 Fly app / 域名与 Vercel，GitHub 仓库换成 v2 代码，数据库用 v2）：
  - 部署产物：`Dockerfile`（python:3.14-slim + 固定 uv 0.12.15 多阶段构建，`uv sync --frozen --all-packages --no-dev --no-editable`）、`.dockerignore`、`fly.toml`（app 沿用 `fuel-records`，区域 nrt，internal_port 8000）、`.github/workflows/fly-deploy.yml`（push main 远端构建）。密钥走 `flyctl secrets`，不进仓库。
  - 域名回退：前端 `DEFAULT_BASE_URL`、`.env.production`、CI 构建环境变量、线上冒烟脚本统一改回 `https://fuel-records.fly.dev`。
  - APK 通道：`app/api/app.py` 补 `/api/v1/app/apk` 流式代理（回源旧 Supabase Storage 公共桶、version_code 作 CDN 缓存键），`WebSettings` 增 `SUPABASE_URL`；`apps/api/scripts/upload_apk.py` 幂等上传。用 v1 同一 keystore 构建并签名 v2 APK（3.3MB），已上传公共桶，HTTP 200 可取。
  - 契约路由测试由 23 条扩到 24 条（新增 APK 代理）。全套验收：后端 28 passed、前端 lint 0 warning / test 74 passed / build 通过。
  - 已知限制：v2 前端尚未接入 `/app/version` 自动更新检查（契约 §4 已标注），APK 需手动安装；本次先保证下载通道可用。
- [x] **批 11 完成**（2026-12-03，CI 门禁、关 mock 联调与契约验收；本批收口提交）：
  - CI：`.github/workflows/ci.yml`——backend `uv sync --all-packages --frozen` + `pytest -q`；frontend `npm ci --legacy-peer-deps` + lint/test/build（构建时 `VITE_USE_MOCK=false`）；tag 推送时跑 `check_version.py` 校验 tag / `frontend/package.json` / `v2_release.sql` 三者一致。Makefile 补 `test` / `frontend-test` / `frontend-build` / `check-version` / `db-release` / `ci` 目标。
  - 版本一致性：`apps/api/scripts/check_version.py` 把 `2.0.0` 转成 `version_code=20000`；`v2_release.sql` 幂等写入 prod app_versions（WHERE NOT EXISTS），`/api/v1/app/version` 现在返回 2.0.0。正反例实测：v2.0.0 通过、v1.1.8 退出码 1。
  - 关 mock：`frontend/.env.development` 与新增 `.env.production` 均设 `VITE_USE_MOCK=false`；前端 DEFAULT_BASE_URL 由 v1 的 `fuel-records.fly.dev` 改为 v2 的 `fuel-records-v2.fly.dev`。MSW 仍保留给单元测试使用。
  - 契约验收：`test_contract_routes.py` 用 `app.openapi()` 断言 23 个接口全注册；`FRONTEND_API_CONTRACT.md` §6 两组清单全部勾选，并注明勾选含义是"后端测试 + 前端 mock 关闭构建 + 路由清单"，线上冒烟另见 `smoke_prod.py`。
  - 验证：后端 28 passed；前端 lint 0 warning / test 74 passed（15 文件）/ build 通过（主 bundle 451KB，CartesianChart 352KB 懒加载）；线上冒烟脚本 `smoke_prod.py` 备用于部署后执行。
- [x] **批 10 完成**（2026-12-03，AI 全权代写；v1 → v2 prod 历史数据已迁移并对账通过）：
  - 数据源：v1 生产库（`backend/.env` 的 DB_PG_URL，只读 SELECT），六张业务表行数 users 3 / app_versions 44 / vehicles 3 / expense_categories 89 / fuel_records 19 / expenses 494。
  - 导出脚本 `apps/api/scripts/export_v1_seed.py`：按外键顺序导出为 `apps/api/migrations/data/v1_seed.sql`（691 行 / 100KB），每条 INSERT 用 `OVERRIDING SYSTEM VALUE` + `ON CONFLICT (id) DO NOTHING`，末尾 setval 重置各表 Identity sequence；密码哈希原样保留（`$2b$` bcrypt），导入后可直接用旧账号登录。
  - prod 迁移：`env.py` 支持 `ALEMBIC_DATABASE_URL` 覆盖（默认仍 test），用同一套迁移在 v2 prod 从空库升到 `2c93d1fea1a2 (head)`，四步 migration 全部执行。
  - 导入脚本 `apps/api/scripts/import_v1_seed.py`：原生 asyncpg 一次执行种子 SQL，随后从 v1 源库与 v2 目标库双向对账。结果：六表行数全一致，`fuel_cost=2208.07`、`amount=23360.70` 两金额合计一致；重复执行第二遍行数不变，幂等性验证通过。
  - 知识点 7/8/17 复练：危险迁移识别用在 FK 命名（autogenerate 生成 `drop_constraint(None)`，人工改显式名否则 downgrade 失败）；导入脚本全程值绑定/固定 SQL，不接受外部标识符；sequence 重置避免主键冲突。v1 旧库只读留档，不再写入。
- [x] **批 9 完成**（2026-12-03，AI 全权代写，无逐步询问；本批收口提交）：
  - 安全内核：`fuel_core/security.py` 实现 bcrypt 哈希/校验与 JWT 签发/解码；`WebSettings` 补 `jwt_expire_minutes`（默认 1440）与 `jwt_algorithm`（默认 HS256），均用 `validation_alias` 兼容无前缀环境变量；默认密钥加长到 32+ 字节消除告警。
  - 表与迁移：`app/model/user.py`（username/email 唯一、hashed_password、is_active、created_at）与 `app/model/app_version.py`；autogenerate 产出 `2c93d1fea1a2_auth_users_versions_and_fks.py`——建 `users` / `app_versions` 并给 vehicles / fuel_records / expenses / expense_categories 的 `user_id` 补外键。人工把四条无名 FK 改为显式命名（否则 downgrade 的 `drop_constraint(None)` 会失败）；upgrade 后 `alembic check` 无差异。
  - 鉴权链路：`app/core/deps.py` 新增 `get_current_user`（HTTPBearer(auto_error=False) → 解码 → type/sub 校验 → 查用户），失败统一 401 裸 `{detail}`；fuel/expense 所有路由改用 `current_user.id` 做数据隔离，**批 7/8 的固定 user_id=1 占位正式作废**。
  - 接口：新增 `/api/v1/auth/login|register|me` 与免登录 `/api/v1/app/version`；`me` 出参补 `created_at`、隐藏 hashed_password，解决契约风险 #2。
  - 测试：`test_auth.py` 6 用例（注册/登录/me、重复注册 400、错密码/篡改/alg=none/缺 token 401、bcrypt 盐、版本免登录与取最新、JWT 配置）；fuel/expense 旧测试加模块级注册 fixture 注入 Bearer token。全套 pytest 27 passed。
  - 知识点 19/20 达成，详见 §2 对应行。
- [x] **批 8 完成**（2026-12-03，AI 全权代写，无逐步询问；本批收口提交）：
  - 依赖与骨架：`domain-expense` 直接声明 sqlalchemy + pydantic；建 `model/schema/service` 三层；Alembic 注册 `domain_expense.model` 后 autogenerate 生成 `58f98ba55884_create_expense_tables.py`（`expense_categories` 自引用 FK + `expenses`），review 仅两条 `create_table`、无危险 add/drop，已 upgrade 到 test 库并通过 `alembic check`。
  - 模型与契约：`Expense`（金额 Numeric(10,2)、三级分类冗余、expense_date 含时分）与 `ExpenseCategory`（parent_id 自引用、level、sort_order）；12 个 Pydantic 模型，出参统一 Decimal→float，分类树递归出参并 `model_rebuild()` 解析前向引用。
  - 服务：`_validate_category_chain` 逐级校验 L1→L2→L3 归属；CRUD + 日期/三级分类筛选（结束日用 `time.max`，与 fuel 的 `<次日` 口径不同）；分类树一次查全表内存组树、三级上限、有子节点拒绝删除（400「请先删除子分类」）。
  - 统计：`get_multi_summary` 用 `CASE WHEN` 一次查询算六卡；`recent_year/month` 同日 clamp 后 +1 天、`recent_week` 固定 7 个自然日，与前端 `summaryPeriodRange` 同源；`get_stats` 支持 none/day/week/month，week 周一起点，**breakdown 纯叶子路径**（不用 ROLLUP，避免前端三级展开父级双算）。
  - 知识点 8 达成：值走 SQLAlchemy 参数绑定；分组标识符走 ORM 属性 + router 正则 + service 白名单三层；注入串实测 422。详见 §2 第 8 点。
  - 路由：`app/api/expense.py` 十接口挂进 `main.py`；POST 201、DELETE 204、错误裸 `{detail}`。
  - 测试：`tests/integration/test_expense_api.py` 四组用例（分类树守卫、CRUD 与筛选、六卡、统计与注入防护）；修复两处 bug（`_leaf_breakdown` 4/5 元组混用、测试 avg_daily 期望值按 31 天算）。全套 pytest 22 passed。
  - 待收尾项：`SPEC/FRONTEND_API_CONTRACT.md` §6 验收清单的勾选统一留到关 mock 联调后，避免"后端绿 but 前端未验证"被误读为全绿。
- [x] **批 7 完成**（2026-12-03，8 步全部落地，本批起改为 AI 全权代写、不再逐步询问；代码提交 `e2583ae`/`ee59355` + 本批收口提交）：
  - 第 1 步：`domain_fuel` 建 `model/schema/service` 三层包；直接声明 `sqlalchemy` 依赖。user_id 占位由用户拍板选 A（固定 1，批 9 换 `current_user`）。
  - 第 2 步：`Base`/`IDMixin`/`TimestampMixin` 上移 `fuel_core.orm`（api 侧 re-export 兼容）；新增 `vehicles`（8 列）与 `fuel_records`（14 列）模型，`user_id` 暂不建 users 外键（批 9 再补）。Alembic autogenerate 生成 `77ea8c917a93_create_fuel_tables.py`，仅两条 `create_table`、无危险 add/drop 组合；已 upgrade 到 test 库并 `alembic check` 无差异。
  - 第 3 步：Pydantic 契约 10 个模型（`VehicleCreate/Out`、`FuelRecordCreate/Update/Out/ListOut`、统计四类）；统一 `as_float()` 把 PG `Decimal` 转 JSON number，对齐前端字段类型。
  - 第 4 步：`service/record.py` 实现 CRUD、单价 `cost/volume`、基线判定、ADR-001 加满参考里程与级联 `recalculate_consumption`；里程单调递增校验；领域异常 `FuelNotFound/FuelConflict` 由 api 层翻译，保持域层不依赖 FastAPI。
  - 第 5 步：`app/api/fuel.py` 挂九个接口（`/api/v1/vehicles/`、`/records/`、`/stats/*`），`main.py` include；POST 201、DELETE 204、错误响应裸 `{detail}`，与批 4/5 的异常与信封链路一致。
  - 第 6 步：统计三接口——summary 单条聚合、timeline day/week/month 分桶、monthly 复用 month；日期过滤真实生效，`group_by` 正则白名单 + service 自检（知识点 8 的标识符白名单口径）。
  - 第 7 步：知识点 17 实验脚本 `apps/api/scripts/benchmark_recalculate.py`：8 条记录实测短事务 9.483s / 单事务 4.964s，UPDATE 都是 8 条，往返 8→1。生产实现保持单事务。
  - 第 8 步：`tests/integration/test_fuel_api.py` 四组端到端用例（车辆、记录 CRUD 与派生字段、统计日期过滤、业务错误裸 detail）。修复 `vehicle_ids` 集合推导把标量当 ORM 行的 bug；全套 pytest 18 passed。
  - 注：前端契约里 `POST /vehicles` 统一 201；`/health` 与非 `/api/` 路径仍走批 5 的信封放行规则。
- [x] **批 6 完成**（2026-12-03，7 步全部落地，5 笔代码提交 `b3452da`/`f50b030`/`8b45cbb`/`49989be`/`b9ee2f9`）：
  - 第 1 步：`app/model/base.py` 建 `Base(DeclarativeBase)` + `IDMixin`（Identity）+ `TimestampMixin`，对齐 framework 的声明式基类风格。
  - 第 2 步：`apps/api/alembic.ini`（`script_location = %(here)s/migrations`）+ `migrations/env.py`（显式 `load_dotenv` 根 `.env` 解决 cwd 读不到配置；`async_engine_from_config` + `connect_args={"statement_cache_size": 0}` 适配 Supabase pooler 6543）。统一命令从仓库根跑 `uv run alembic -c apps/api/alembic.ini ...`。
  - 第 3–4 步：`script.py.mako` 迁移模板 + 空基线 `3541a9e1917a_baseline_empty.py`（upgrade/downgrade 均空实现）；`upgrade head` 后 test 库只有 `alembic_version` 一张表。Makefile 补 `alembic-connect` / `db-migrate message="..."` / `db-upgrade` 三目标及 `.PHONY`。
  - 第 5–6 步：`core/database.py` 建异步引擎与 session 工厂，`get_engine(env)`/`get_sessionmaker(env)` 按环境缓存；`get_db(request)` 读 `X-Database`（缺失 / 非法 / test → test，仅 prod → prod），`session.begin()` 管事务生命周期；`deps.py` 删演示依赖、只重导出 `get_db`（批 3 的 DI 机制已验收）。
  - 第 7 步：`tests/integration/test_database.py` 5 用例（环境隔离、默认/显式/非法 header、真实连 test 与 prod 只读 SELECT 1）。修复跨 event loop 复用 bug：`_current_loop_id()` + `_cache_key()` 按 `(env, loop_id)` 分桶——Starlette TestClient 每次 `.get()` 都新建 loop，旧的单实例缓存会报 `Future attached to a different loop` / `InterfaceError`；生产 uvicorn 单 loop 无感。pytest 14 passed。
  - 知识点 7 的"危险迁移识别"另在 `/tmp/alembic_rename_demo` 用隔离 SQLite 演示（详见 §2 第 7 点），演示文件未进主仓。
  - **范围说明**：批次表原定"+ 迁移锁"未做；本批以 Makefile 三目标 + 空基线落地，未引入并发迁移锁。prod / test 均为新 Supabase 空库，v1 表结构与数据留待批 7–10。
- [x] **批 5 完成（信封部分）**（2026-11-30，7 步全部落地，7 笔提交 `7959af5`/`3f0572b`/`bda7109`/`b3e679f`/`edb6893`/`de20d1d`/`aa83dfd`）：
  - 后端：第 1–2 步建并注册 `middleware/response.py`（成功响应包 `{code:"0",data,message}`；五条放行：非 /api/、exception_handled、stream、HEAD、无 body 状态码）；handlers.py 加 `request.state.exception_handled=True` 让错误响应保持裸 `{detail}`。
  - 前端（方案 A）：第 3 步 `client.ts` 建 `createApiClient()` 共享工厂 + 拆包拦截器；第 4–5 步 fuel/expense/auth 三个 api 全改用工厂，18 处解包点一行未改。
  - 第 6–7 步两端测试：后端 4 用例（套信封/裸 detail/非 api 放行/204 放行）、前端 2 用例（信封拆包/错误放行）。验证：后端 9 passed、前端 15 文件/74 passed、lint 0 warning、tsc 通过。
  - **范围说明**：批次表原定"信封 + OpenAPI 定制 + 生产关 docs"，本批只完成信封链路；知识点 5（OpenAPI schema 定制）与 6（生产关 docs）经用户 2026-11-30 拍板留待后续批次，当前 /docs /redoc /openapi.json 仍默认开放。
- [x] **批 4 完成**（2026-11-27，6 步全部落地，5 笔代码提交 `cbe9837`/`ba8008c`/`6ac8004`/`dded30d`/`eb99efb`）：
  - 第 1–3 步：`exception/base.py`（BusinessException：message 对外/detail 仅日志/original_exception）、`errors.py`（三业务异常子类 + ERROR_MAP + PROTOCOL_ERROR_MAP）、`handlers.py`（MRO 查表 → 裸 `{detail}` 响应；500 记 error 带堆栈但对外固定消息）。
  - 第 4–5 步：`exception/__init__.py` 包级导出四异常类；`main.py` 注册 RequestValidationError/HTTPException/Exception 三类 handler。修复两处日志缺陷：4xx 分支改用绑定 logger（否则 format 的 `{extra[request_id]}` 报 KeyError）、中间件把 request_id 挂到 `request.state` 供 handler 取用——实测 404 三条日志带同一 uuid。
  - 第 6 步：`tests/integration/test_exceptions.py` 三条端到端用例（业务404/400/500 不泄露细节）；fixture 用 `raise_server_exceptions=False` 让路由内异常走完整 ASGI 异常链。顺带给 `pyproject.toml` 的 `asyncio_default_fixture_loop_scope` 补全 5 个可选值注释。
  - 与 framework 的有意偏差：错误响应用契约要求的裸 `{detail}`，不用 framework 的 `{code,message,data}`（批 5 信封时再处理）。
  - 验收：知识点 15 达成，pytest 5 passed、smoke 1 passed。
- [x] **批 3 完成**（2026-11-25，7 步全部落地，4 笔代码提交 `6bfa2f8`/`113e437`/`6b410f7`/`85ec00f`）：
  - 第 1–4 步：中间件接入 + request_id 日志链路（详见下条）。
  - 第 5 步：建 `core/deps.py` 骨架，`get_request_marker` 生成器依赖。
  - 第 6 步：追加 `get_timing_probe`，实测 yield 时序 `[依赖准备]→[路由函数]→[依赖收尾]`，知识点 11 验收达成。
  - 第 7 步：`main.py` lifespan 瘦身为 yield 空壳，移除 print（保留 `import os`——health 路由的 pid 仍需），待批 7+ 域迁移填入建表/种子。
  - 知识点 11、12、14 完成；知识点 13 进行中（"鉴权放中间件"实验未做）。全程 pytest 2 passed。
- [x] **批 3 第 1–4 步完成**（2026-11-25，commit `6bfa2f8`）：① `main.py` 模块级调 `setup_logging()`；② `create_app()` 内调 `register_middleware()`；③ `log.py` format 恢复 `{extra[request_id]}`；④ 新增 `middleware/` 三文件（`process_time` 计时响应头、`logging` 生成 uuid 并 `logger.bind` 注入、`__init__` 用 `inspect.isclass` 统一注册）。实测 `/health` 返回 200、两条日志带同一 request_id、`X-Process-Time` 头生效、pytest 2 passed。知识点 14 端到端验收达成。第 5–7 步见上方批 3 完成条。
- [x] **批 2 完成**（2026-11-20，commit `0de66fd` 代码 / `642e7b1` 进度）：三个功能点全部落地——① `fuel_core/config.py` 四组 Settings（Common/Web/DB/Log + env_prefix，JWT 用 `validation_alias="JWT_SECRET"` 解法 A，现有 .env 不改可读，commit `6ae8d86`）；② `fuel_core/log.py` setup_logging（production `serialize=True` JSON / 开发彩色走 stdout）+ `request_id_var` ContextVar 定义（批 2 只定义不接中间件，format 里 request_id 段注释掉避免 KeyError）；③ `apps/api/.env.example` 7 变量占位（双库 `+asyncpg` 连接串、JWT_SECRET 无前缀）。验证：7 变量映射自检通过、生产 JSON 可 `json.loads`、pytest 2 passed、零行为变更。知识点 14 的 request_id 端到端验收留批 3。
- [x] **批 1 完成**（2026-11-18，commit `c972733`）：三个功能点全部落地——① `app/` 建 `api/core/exception/model/schema/service` 六层空骨架（各带空 `__init__.py`，commit `f1e9b87`）；② `tests/` 建 `unit/integration/e2e` 三档 + 4 个 `__init__.py`，health 归 integration、async demo 归 unit（`git mv` 保留 rename）；③ 根 pyproject 声明 `smoke` marker、health 用例打 `@pytest.mark.smoke`。自检全绿：`pytest -q` 2 passed、`-m smoke` 与 `-m "not smoke"` 各 1 passed/1 deselected、`--markers` 可见说明、`--strict-markers` 2 passed。全程零行为变更。
- **批 1 开工体检与批次表修正**（2026-11-18）：只读通查确认五包、依赖单向、89 包、2 测试 `2 passed` 与阶段一收口一致；但发现 §3 批 1 原文"目录改名 `routers→api` 等"针对的是 v1 复数旧目录，本仓 `apps/api/app/` 只有 `main.py` + `__init__.py`，全仓无这些目录，故无对象可改。用户三点拍板并已同步进 §3 与知识点 16：① 改为**按 framework 风格建立分层骨架**（`api/core/exception/model/schema/service` 空目录 + `__init__.py`）；② 测试分档按 **三档 `unit/integration/e2e` + `smoke` marker**（framework 口径，"四档"措辞作废）；③ **保持 `tests/` 复数、根 `testpaths` 不动**。
- 阶段三分工（2026-12-03 更新）：批 0–6 为**用户手动实现 + AI 讲解 review**；批 7 起改为 **AI 全权代写、按步推进、不再逐步询问，直至上线部署**（详见 §5）。批 0 的 ADR 是用户临时授权 AI 代笔，不沿用。

**批次重排决策（2026-11-18 用户拍板）**：原 9 批方案调整为 §3 的 12 批 + 加分菜单，六项决定——
- **(g) 批 2 两项细化（2026-11-19 拍板）**：
- **(h) 批 3 三项细化（2026-11-20 拍板）**：① 依赖注入函数按原字面建 `apps/api/app/core/deps.py`（framework 实际把 get_db 放 core/database.py，本项**有意不同构**）；② lifespan "迁移移出"措辞作废（本仓从无迁移），改为装配位（接 setup_logging + 资源初始化占位）；③ get_db 用**不连库的假 session 占位**练 DI 机制，真 engine 留批 6 替换。① 配置拆 **framework 四组** `Common/Web/DB/Log` + `env_prefix`（JWT 密钥归 Web 组），不按知识点 4 原字面三组；② 双库 header **统一 `X-Database`**（前端契约不变，v1 的 `X-Database-Env` 作废）——照搬 v1 会让前端 `X-Database: test` 被忽略、静默落 prod 库，属危险方向。
- **(a) 信封：做。** 后端中间件包 `{code, data, message}`；前端**不改 16 处 `api.ts` 解包点**，改为在 `client.ts` 加 axios 响应拦截器统一拆包（检测信封结构则 `data = data.data`，错误响应 `{detail}` 与非 `/api/` 路径放行）。批 5 两端同批上线。知识点 #10 为此补录。
- **(b) 批 0 保留**，ADR-006/007 单独一批。
- **(c)** 按 §3 重排后的批次执行（每批聚焦 1–3 个知识点，域迁移拆成 fuel/expense/auth 三批）。
- **(d) 新库 prod + test 两套**：全程先用 test 联调，验证无误再切 prod；双库 header 语义保留。
- **(e) 旧库迁移后只读留档**，不再写入。
- **(f) 历史数据几千条**：导出成**可版本控制的 SQL 种子脚本**（照搬 framework `data.sql` 的 `OVERRIDING SYSTEM VALUE` + `ON CONFLICT DO NOTHING` 幂等写法），不整库 pg_dump。
- **数据库迁移口径**：全新空库用 v2 最终 model 生成**基线迁移**一次建表，不重放 v1 那 4 步历史 revision。数据导入按外键顺序（users → 车辆/分类 → 记录/账目 → 校验收尾），保留原主键并重置 sequence，重算油价等派生字段。

说明：这一节是决策留痕，不是待办——具体执行仍以 §3 批次表为准。

---

## 5. 协作规则（硬性，不可违反）

> **2026-12-03 用户重大变更，覆盖本节原有全部规则**：后续所有内容用户不再手写，AI 全权代写，按计划一步一步完成但**不再逐步询问**，直到上线部署。以下为新规则。

1. **全权代写、持续推进**：批 7 剩余步骤、批 8–11、收尾联调与上线部署均由 AI 直接写代码、改文件、提交；旧的「一步一停 / 每步先问 / 不得自动改代码 / 改前先问」规则作废。
2. **仍按步推进**：每批先报总步数，一步做完自检通过即提交，直接进下一步，不等用户确认。原本需拍板的决策由 AI 自行选合理方案，并在 §4 进度或工作日志中记录假设与理由；只有缺凭据或不可逆生产操作才停下报告。
3. **保留学习属性**：代码注释规范不变——每行尽量带知识点注释，结构为「官方概念 → 当前实现」；取舍优先与 framework 一致。
4. **进下一步前先整体体检**：只读通查项目现状（五个 pyproject、根配置、`__init__.py`、git 状态、`uv tree`、venv 包、本文件进度），发现不一致先自行修正再推进。
5. **每步硬门槛**：写完跑 `uv run pytest -q`（前端必要时 `npm test` / `npm run lint` / `npm run build`），绿了才提交。分工见 §0（阶段三现已改为 AI 代写）；`~/Code/fuel_records` 与 `~/Code/du_yi/python-framework` 只读。

---

## 6. 目标架构

- **模块化单体**：一个 `apps/api` 部署单元；`packages/` 下 `fuel-core` + `domain-fuel` / `domain-expense` / `domain-docs`。
- **依赖单向**：`api → domain-* → fuel-core`。准确机制见 §2 第 1 点的理解锚点——共享 venv 里越界 import **会成功**；边界靠"声明 + `uv sync --package X` 环境裁剪 + CI 静态检查"三层约束，不是语言级强制。
- **全异步**：async SQLAlchemy + asyncpg，按域分批迁（内核 → fuel → expense）。
- **前端**：九宫格首页（记账 / 油耗 / 文档三格），模块内路由保留 `/fuel/*`、`/expense/*`；mock 用 MSW 拦截真实 HTTP。

---

## 7. 记录规范

每完成一批，两边各留一条：

- **AI 负责**（机械部分）：更新本文件 §2 的状态列与 §4 的进度。
- **用户负责**（理解部分）：在对应知识点下补一段"我为什么这么理解"，或在提交信息里写一句话结论。
- AI 会在每批结束时**点名要求**用户补哪几条，不要求整篇重写。

**判断"学会了"的标准**：能不看资料说出这一点的"为什么"，并能给出那条复现命令。
