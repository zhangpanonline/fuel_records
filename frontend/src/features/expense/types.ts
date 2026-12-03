/** expense 领域类型 — 对齐后端 schema（从 v1 api.ts 拆出） */

/** 三级分类树节点（后端返回嵌套结构） */
export interface ExpenseCategory {
  id: number
  name: string
  level: number
  sort_order: number
  children: ExpenseCategory[]
}

export interface Expense {
  id: number
  amount: number
  category_l1: string
  category_l2: string
  category_l3: string
  note: string | null
  expense_date: string
  created_at: string
  updated_at: string | null
}

export interface CreateExpensePayload {
  amount: number
  category_l1: string
  category_l2: string
  category_l3: string
  note?: string
  expense_date: string
}

export interface UpdateExpensePayload {
  amount?: number
  category_l1?: string
  category_l2?: string
  category_l3?: string
  note?: string
  expense_date?: string
}

export interface ExpenseListResponse {
  items: Expense[]
  total: number
  page: number
  page_size: number
}

export interface CreateCategoryPayload {
  name: string
  parent_id?: number
  sort_order?: number
}

export interface UpdateCategoryPayload {
  name?: string
  sort_order?: number
}

/** 记账列表筛选 */
export interface ExpenseFilters {
  startDate?: string
  endDate?: string
  categoryL1?: string
  categoryL2?: string
  categoryL3?: string
}

/** 分类占比项 */
export interface BreakdownItem {
  category_l1: string
  category_l2: string | null
  category_l3: string | null
  total: number
  percentage: number | null
}

/** 按时间聚合的统计项 */
export interface PeriodItem {
  period: string
  total: number
  count: number
  breakdown: BreakdownItem[]
}

/** 统计响应：group_by=none 时给汇总+占比，否则给 items */
export interface ExpenseStatsResponse {
  group_by: string
  total_amount?: number
  record_count?: number
  avg_daily?: number
  category_breakdown?: BreakdownItem[]
  items?: PeriodItem[]
}

/** 本年/月/周 与 近一年/月/周 的对比汇总 */
export interface MultiSummaryResponse {
  current_year: number
  current_month: number
  current_week: number
  recent_year: number
  recent_month: number
  recent_week: number
}
