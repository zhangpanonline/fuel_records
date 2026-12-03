# 前端接口契约（阶段三后端改造依据）

> **这份文档的方向**：前端已在阶段二定稿，接口形态由 `src/features/*/api.ts` + `types.ts` + MSW mock 锁定。
> 阶段三后端重构时，**后端照本文档实现接口去适配前端**（不是反过来）。
>
> 盘点日期：2026-11-17。共 **23 个接口**：认证 3 + 油耗 9 + 记账 10 + 更新检查 1。
> 每个接口的权威来源是"前端文件"列指向的源码；本文档是便于后端通读的汇总。

---

## 0. 全局约定（所有接口适用）

| 项 | 值 | 来源 |
|---|---|---|
| Base URL | `https://fuel-records.fly.dev/api/v1`，可由 `VITE_API_BASE_URL` 覆盖 | `shared/api/client.ts` |
| 鉴权 | `Authorization: Bearer <token>`，token 存 localStorage `fuel_token` | 同上 |
| 双库切换 | `X-Database: prod \| test` 请求头，存 localStorage `fuel_db_env` | 同上 |
| 响应格式 | **统一响应信封 `{ code: string, data: T, message: string }`**（2026-11-18 决策，原为裸数据）。成功响应由后端中间件统一包一层；前端在 `client.ts` 加 axios 响应拦截器统一拆包（`data = data.data`）还原裸数据，上层 `api.ts` 无需逐个改。错误响应仍是裸 `{ detail: string }`，不走信封 | `shared/api/client.ts`（拦截器）；framework `core/middleware/response.py` |
| 日期格式 | `YYYY-MM-DD` 字符串 | 各 `fetch*` 的 params |

> **信封联动（2026-11-18 用户拍板「做」）**：后端批 5 引入统一信封时，前端在同批加 `client.ts` 响应拦截器拆包，避免改动 `fuel/api.ts`、`expense/api.ts` 共 16 处解包点。拦截器放行规则：非 `/api/` 路径、错误响应 `{detail}`、无 body 状态码（204/304 等）、流式响应、HEAD 请求——与 framework `unified_response` 中间件的跳过条件一致。两端必须同一天上线，否则前端拆包错位。详见 `LEARNING.md` §4 决策 (a)。

---

## 1. 认证（3 个）

| 方法 | 路径 | 入参 | 出参 | 前端调用 | 后端注意 |
|---|---|---|---|---|---|
| POST | `/auth/login` | body `{ username: string, password: string }` | `{ access_token: string, token_type: string }` | `shared/api/auth.ts: login()` | token 存 localStorage；`token_type` 前端不读但要返回 |
| POST | `/auth/register` | body `{ username, password }` | 不读返回值 | `shared/api/auth.ts: register()` | 前端当前登录页不用注册，但接口保留 |
| GET | `/auth/me` | 无 | `{ id: number, username: string, created_at?: string }` | `shared/api/auth.ts: getCurrentUser()`（当前未被页面调用，预留） | ⚠️ **字段差异**：v1 后端 `UserResponse` 是 `{ id, username, email, is_active }`，**没有 created_at**。前端类型期望 created_at 可选，有则显示，无则不报错——但后端若按 v1 原样返回，前端拿不到创建时间 |

---

## 2. 油耗域（9 个）

### 2.1 加油记录

| 方法 | 路径 | 入参 | 出参 | 前端文件 |
|---|---|---|---|---|
| GET | `/records/` | query: `page`(1起), `page_size`(默认20), `vehicle_id?`, `start_date?`, `end_date?`, `is_full_tank?`(bool), `note?` | `{ total, page, page_size, records: FuelRecord[] }` | `features/fuel/api.ts` |
| POST | `/records/` | body: `{ vehicle_id, mileage, fuel_volume, fuel_cost, is_full_tank?, note?, record_date? }` | `FuelRecord`（201） | 同上 |
| PUT | `/records/{id}` | body: `{ mileage?, fuel_volume?, fuel_cost?, is_full_tank?, note?, record_date? }` | `FuelRecord` | 同上 |
| DELETE | `/records/{id}` | path: id | 204 空 | 同上 |

`FuelRecord` 出参字段（缺一不可，前端直接渲染）：

```
id, user_id, vehicle_id, mileage, fuel_volume, fuel_cost,
unit_price, is_full_tank, is_baseline, fuel_consumption,
note, record_date, created_at
```

> `unit_price` / `fuel_consumption` 是后端派生值，前端不计算（mock 里 `unit_price = fuel_cost / fuel_volume`）。
> **油价展示 / 重算口径**：加油记录列表在详情行展示 `油价 ¥{unit_price}/L`（`RecordList.tsx`），字段来自后端。**PUT 更新 `fuel_cost` 或 `fuel_volume` 时后端必须重算 `unit_price`**（`fuel_volume > 0` 才除，否则给 null），否则前端编辑后油价显示旧值。mock 已按此实现（`mocks/handlers/fuel.ts` 的 PUT 分支）。

### 2.2 车辆

| 方法 | 路径 | 入参 | 出参 | 后端注意 |
|---|---|---|---|---|
| GET | `/vehicles/` | 无 | `Vehicle[]`（**裸数组**，非 `{vehicles: []}`） | 与 v1 一致 |
| POST | `/vehicles/` | body `{ name, plate?, initial_mileage }` | `Vehicle` | ⚠️ 前端 mock 返回 **201**，v1 后端是 200。前端不读 status，两种都能跑，但建议统一 201 |

`Vehicle` = `{ id, user_id, name, plate, initial_mileage, is_active, created_at }`

> 前端**没有**车辆更新/删除接口（v1 后端有 `PUT/DELETE /vehicles/{id}`），阶段二 UI 不提供这两个操作。后端可保留但前端不调。

### 2.3 油耗统计（3 个，均需 `vehicle_id`）

| 路径 | 必填 query | 可选 query | 出参 |
|---|---|---|---|
| `/stats/summary` | `vehicle_id` | `start_date`, `end_date` | `{ record_count, total_mileage, total_fuel_volume, total_fuel_cost, avg_consumption, avg_unit_price }` |
| `/stats/timeline` | `vehicle_id`, `group_by`(day/week/month) | `start_date`, `end_date` | `{ items: [{ period, count, total_volume, total_cost, avg_consumption }] }` |
| `/stats/monthly` | `vehicle_id` | `start_date`, `end_date` | `{ months: [{ period, count, total_volume, total_cost, avg_consumption }] }` |

> 与 v1 后端签名一致。**关键行为**：日期范围前端会传，且 `queryKey` 含日期——后端必须真的按日期过滤，否则前端切时段数字不变（mock 已实现实时过滤，见第 5 节）。

---

## 3. 记账域（10 个）

### 3.1 记账记录

| 方法 | 路径 | 入参 | 出参 |
|---|---|---|---|
| GET | `/expenses/` | query `page`, `page_size`, `start_date?`, `end_date?`, `category_l1?`, `category_l2?`, `category_l3?` | `{ items: Expense[], total, page, page_size }` |
| POST | `/expenses/` | body `{ amount, category_l1, category_l2, category_l3, note?, expense_date }` | `Expense`（201） |
| PUT | `/expenses/{id}` | body 同上，字段全可选 | `Expense` |
| DELETE | `/expenses/{id}` | path id | 204 空 |

`Expense` = `{ id, amount, category_l1, category_l2, category_l3, note, expense_date, created_at, updated_at }`

> 注意记账记录用 `expense_date`，油耗记录用 `record_date`——两个域字段名不同，别搞混。

### 3.2 分类树

| 方法 | 路径 | 入参 | 出参 |
|---|---|---|---|
| GET | `/expenses/categories` | 无 | `{ categories: ExpenseCategory[] }`（**包一层 categories**） |
| POST | `/expenses/categories` | body `{ name, parent_id?, sort_order? }` | `ExpenseCategory`（201） |
| PUT | `/expenses/categories/{id}` | body `{ name?, sort_order? }` | `ExpenseCategory` |
| DELETE | `/expenses/categories/{id}` | path id | 204；**有子节点时 400 + `{detail: "请先删除子分类"}`** |

`ExpenseCategory` = `{ id, name, level, sort_order, children: ExpenseCategory[] }`（递归三级）

> 前端统一按 `level` 字段判断层级，不靠 children 推断。删除有子节点的分类必须返回 400，前端会显示该错误文案。

> **开发期 mock 持久化**：expense mock 状态（记账 + 分类树）落在 localStorage key `mock_v2_expense_store_v2`，刷新页面不丢，模拟真实后端持久性；ID 从恢复数据续号。`resetExpenseStore()`（`mocks/handlers/expense.ts`）可清回 fixture。**此行为仅开发 mock，阶段三接真后端后自然失效**，后端按上表实现持久化即可。
>
> **分类树数据源（2026-11-18）**：mock 的 `mockCategories` 已换成**真实后端 prod 库分类树快照**（9 个一级 / 24 个二级 / 48 个三级 / 共 81 节点，id 3~100 不连续，`sort_order` 全为 0，按 id 升序即展示顺序）。假账记录的分类路径已映射到真实树的对应项，保证明细/统计/筛选自洽。阶段三接真后端时前端无需改分类相关代码。快照抓取方式：账号登录后 `GET /api/v1/expenses/categories`（带 `Authorization: Bearer <token>` 与 `X-Database` 头），prod 与 test 库分类树一致。

**分类层级固定三级的双重约束（2026-11-17 定稿）**：
- `level` 取值只有 1 / 2 / 3，`parent_id` 指向的父节点 level ≥ 3 时，`POST /expenses/categories` 必须返回 **400 + `{ detail: "分类最多 3 级，不能再添加子分类" }`**（前端分类管理页会 hide 三级节点的「+」按钮，接口仍需独立校验，防止绕过 UI 直调）。
- 前端共享常量：`frontend/src/features/expense/expenseUtils.ts` 的 `MAX_CATEGORY_LEVEL = 3`；mock 实现见 `mocks/handlers/expense.ts` 的 POST 分支。
- 分类选择器另有纯前端的搜索 / 频率记忆（localStorage：`expense_last_category`、`expense_category_counts`，最近 7 天 Top 8），**不经过后端**，阶段三无需为它设计接口。

### 3.3 记账统计

| 路径 | 必填 query | 其他 query | 出参 |
|---|---|---|---|
| `/expenses/multi_summary` | 无 | 无 | `{ current_year, current_month, current_week, recent_year, recent_month, recent_week }`（均为 number，6 张卡的数据源） |
| `/expenses/stats` | `start_date`, `end_date` | `group_by`(none/day/week/month), `category_l1?`, `category_l2?`, `category_l3?` | 见下 |

`/expenses/stats` 出参（`ExpenseStatsResponse`）：

```
{
  group_by: string,
  // group_by=none 时：
  total_amount?: number, record_count?: number, avg_daily?: number,
  category_breakdown?: [{ category_l1, category_l2, category_l3, total, percentage }],
  // group_by!=none 时：
  items?: [{ period, total, count, breakdown: [...] }]
}
```

> ⚠️ **`category_breakdown` / `breakdown` 必须是「纯叶子路径」口径（2026-11-18 定稿）**：每条账按其**最细分类**出现一次——记到三级就出 `(l1,l2,l3)`，只记到二级就出 `(l1,l2,null)`，只记到一级就出 `(l1,null,null)`；`percentage` 由前端按「占直接父级」自行重算，后端给的值前端不使用。
> **不可照搬 v1 的 `GROUP BY ROLLUP(l1,l2,l3)`**：ROLLUP 会多出一级汇总行（=子级之和），前端 `buildBreakdownTree()` 按叶子累加会造成父级金额**重复计算**。阶段三请改为按最细分类 `GROUP BY category_l1,category_l2,category_l3`（或返回前过滤掉汇总行）。
> 前端据此把 flat 列表聚合成三级占比树，支持一级→二级→三级就地展开（用户 2026-11-18 选定「内联展开 + 百分比占本级父类」）。

**6 张卡的时间口径（`multi_summary` 的核心语义，后端必须实现）**：

| 字段 | 区间 | 类型 |
|---|---|---|
| `current_year` | 今年 1/1 00:00 → 今天 23:59:59 | 自然年 |
| `current_month` | 本月 1 日 00:00 → 今天 | 自然月 |
| `current_week` | 本周一 00:00 → 今天（周一起算） | 自然周 |
| `recent_year` | 去年同月同日 **+1 天** → 今天（不含起始日） | 滚动一年 |
| `recent_month` | 上月同日 **+1 天** → 今天（不含起始日） | 滚动一月 |
| `recent_week` | 上周同天（同星期几）**+1 天** → 今天（不含起始日） | 滚动一周（7 个自然日） |

三个 `recent_*` 是**统一语义**：从"上一周期的同日/同天"的次日开始，算到今天。所以"近一周"是 7 个自然日（含今天），不是 `today−7` 的 8 个日期点。

**前端统计页交互（2026-11-18 定稿，后端知悉即可）**：
- 六张摘要卡均可点击，跳 `/expense/stats?period=<字段key>`；统计页用与后端 §3.3 **同一套口径**在前端算出 `start_date`/`end_date`（`summaryPeriodRange()` in `expenseUtils.ts`，含月末 clamp），再调 `/expenses/stats`。所以卡片金额（multi_summary 给）与进入后的区间统计必须一致，阶段三两处口径要同源。
- 也支持 `/expense/stats?start=YYYY-MM-DD&end=YYYY-MM-DD` 形式的自定义区间直达（URL 参数名是 `start`/`end`，内部再映射为接口的 `start_date`/`end_date`）。
- 统计页趋势图粒度按区间跨度自适应（≤31 天用 `day`、≤180 天用 `week`、其余 `month`），后端 `group_by=week` 必须按**周一为起点**聚合（与 fuel 域一致）；`group_by=none` 同时承担汇总卡、分类排行、环比对比三处数据源。

> ⚠️ **与 v1 的行为差异（阶段三必须修改，不要照搬）**：v1 后端 `get_multi_summary()` 里 `recent_year` 已是"去年同日+1天"，但 `recent_month` 写的是 `today − timedelta(days=30)`、`recent_week` 写的是 `today − timedelta(days=7)`。用户 2026-11-17 定稿口径为上表，**阶段三按新口径实现**。v1 测试里锁住的两个边界仍然保留：`recent_year` 排除去年同日当天、`current_week` 从周一开始。

> **边界处理（实现要点）**：当"上月同日"不存在时（如 3/31 的上月是 2 月、无 31 日；闰年 2/29 的上一年无 2/29），需 clamp 到目标月最后一天（3/31 → 2/28）再 +1 天。v1 直接 `date(year, month, day)` 会在这些日期抛 `ValueError`，阶段三要一并修掉。

---

## 4. 应用更新检查（1 个）

| 方法 | 路径 | 入参 | 出参 | 状态 |
|---|---|---|---|---|
| GET | `/app/version` | 无（**无需登录**） | `{ version_code, version_name, release_notes, apk_url, created_at }` | ⚠️ 前端**尚未接入**，目前是假的重试 |

v1 后端已有此接口。阶段三前端接真实更新检查时直接调，无需后端改动（除非改字段名）。

---

## 5. 对接风险清单（按优先级）

| # | 风险 | 说明 | 处理 |
|---|---|---|---|
| 1 | **`multi_summary` mock 写死** | MSW handler 直接返回固定 `{822,822,60,822,822,60}`，与账目数据脱钩。前端测试只验证了渲染格式，没验证算得对 | 后端实现真实计算后，前端需加一个"记账后卡片数字变化"的集成测试；目前 mock 可暂不改，但对接时要意识到页面数字是假的 |
| 2 | **`current_user` 字段差异** | 前端 `UserInfo` 期望 `created_at?`，v1 后端返回 `email`/`is_active` 无 created_at | 阶段三决定：后端补 created_at，或前端去掉该字段展示 |
| 3 | ~~统一响应信封~~ **已决策：做（2026-11-18）** | 后端加信封中间件；前端在 `client.ts` 加响应拦截器统一拆包，**不改 16 处 `api.ts` 解包点** | 批 5 两端同批上线；拦截器放行 `{detail}` 错误、非 `/api/`、204/304、流式、HEAD |
| 4 | **POST /vehicles 状态码** | 前端 mock 201，v1 后端 200 | 建议统一 201（前端不读 status，风险低） |
| 5 | **mock 行为不一致** | fuel 统计 mock 从内存实时算（切时段真会变）；expense `multi_summary` 写死 | 不要以为前端 mock 都等价于后端逻辑——只有标了"实时计算"的才是 |
| 6 | **双库 header** | `X-Database: test` 切换测试库 | 后端需实现该 header 的数据库路由（v1 已有）；对接测试时验证 prod/test 数据隔离。**2026-11-18 决策**：新环境建 prod + test 两套 Supabase，全程先用 test 联调，验证无误再切 prod；旧库迁移后只读留档 |
| 7 | **六卡口径与 v1 不同** | v1 的 `recent_month`=`today−30`、`recent_week`=`today−7`，用户定稿改为"上月/上周同日 +1 天" | 阶段三按第 3.3 节新口径实现，验证 7/8 月跨月边界与月末 clamp；前端无需改（只渲染数字） |

---

## 6. 后端改造逐条验收清单

阶段三后端每完成一个接口，对照勾选；前端可用 MSW 关闭 + 真后端地址跑一遍。

> 2026-12-03 批 11 更新：以下勾选表示「后端集成测试通过 + 前端 mock 关闭后 build/lint/test 通过 + 契约路由清单测试覆盖 23 接口」；线上只读冒烟见 `apps/api/scripts/smoke_prod.py`。

- [x] 认证：login / register / me（注意 #2 字段差异）—— me 已补 created_at
- [x] 记录：records 的 GET(含全部 filter) / POST / PUT / DELETE，派生字段 unit_price、fuel_consumption；**PUT 改金额/油量后 unit_price 重算（除零给 null）**
- [x] 车辆：vehicles GET 裸数组 / POST（201）
- [x] 油耗统计：summary / timeline / monthly，日期过滤真实生效
- [x] 记账：expenses 的 CRUD + 分类过滤，expense_date 字段正确
- [x] 分类树：categories 四接口，子节点删除返回 400 + 指定文案；**父节点 level≥3 时新增返回 400「分类最多 3 级，不能再添加子分类」**
- [x] 记账统计：multi_summary 六区间口径正确 —— current_* 自然周期（周一起）、三个 recent_* 均为"上一周期同日 +1 天 → 今天"（**非 v1 的 today−30/−7**），且跨月/月末 clamp 不抛异常
- [x] 记账统计：stats 的 none / day / week / month 四种 group_by 出参结构（week 按周一起点）
- [x] 分类占比：category_breakdown / breakdown 为纯叶子路径（每条账按最细分类一次，无 ROLLUP 汇总行），否则前端三级展开会重复计算
- [x] 六卡→统计页：点任一张卡带入的区间统计金额，与该卡 multi_summary 数字一致；month-end clamp 边界不崩
- [x] 更新检查：app/version 免登录可访问
- [x] 全局：X-Database 双库路由（新环境 prod + test 两套，全程先用 test）、token 鉴权、错误响应 `{ detail }` 为裸结构
- [x] 响应信封：成功响应统一为 `{code, data, message}`；错误响应 `{detail}` 不套信封；前端 `client.ts` 拦截器拆包后 `api.ts` 16 处解包点无需改（#3）

**新库与历史数据迁移（批 10）**：

- [x] 新 Supabase 建 prod + test 两套连接串；v2 配置按 `CommonSettings / DBSettings / JWTSettings` 拆组，环境变量名不变
- [x] 全新空库用 v2 最终 model 生成**基线迁移**一次建表，不重放 v1 的 4 步历史 revision
- [x] 历史数据（几千条）导出为**可版本控制的 SQL 种子脚本**，用 `OVERRIDING SYSTEM VALUE` + `ON CONFLICT DO NOTHING` 保证幂等可重跑
- [x] 导入顺序遵循外键依赖：users → vehicles / expense_categories → fuel_records / expenses → 校验收尾；分类树先父后子
- [x] 保留原主键 id 并重置各表 sequence 到最大值+1；派生字段（油价 unit_price 等）按新口径重算
- [x] 对账：各表行数、金额合计与旧库一致；旧库迁移后设为只读留档

---

## 7. 前端权威源码索引

后端实现时若本文档字段描述有歧义，以源码为准：

- 传输层约定：`frontend/src/shared/api/client.ts`
- 认证：`frontend/src/shared/api/auth.ts`，类型 `frontend/src/shared/types/common.ts`
- 油耗接口：`frontend/src/features/fuel/api.ts`，类型 `frontend/src/features/fuel/types.ts`
- 记账接口：`frontend/src/features/expense/api.ts`，类型 `frontend/src/features/expense/types.ts`
- mock 行为：`frontend/src/mocks/handlers/fuel.ts`、`frontend/src/mocks/handlers/expense.ts`
- 后端对照（v1，只读）：`~/Code/fuel_records/backend/routers/`
