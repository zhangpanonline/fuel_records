/**
 * expense 领域 API — 纯请求函数，不含状态管理。
 * 状态交给 hooks.ts 的 TanStack Query。
 */
import { getBaseUrl, getDbEnv, getToken, createApiClient } from '@/shared/api/client'
// 官方概念：createApiClient 是批 5 的共享工厂，内部挂了信封拆包拦截器
// 当前实现：删掉 import axios（不再自己 create），改用共享工厂；其余 import 不变
import type {
  Expense,
  ExpenseListResponse,
  CreateExpensePayload,
  UpdateExpensePayload,
  ExpenseFilters,
  ExpenseCategory,
  CreateCategoryPayload,
  UpdateCategoryPayload,
  ExpenseStatsResponse,
  MultiSummaryResponse,
} from './types'

// 官方概念：每次请求重建实例，动态读最新 token/db/baseURL（切换设置后立即生效）
// 当前实现：改用共享工厂并传入原本的 baseURL/headers；拆包拦截器随工厂自动带上，解包点不动
function client() {
  const token = getToken()
  return createApiClient({
    baseURL: `${getBaseUrl()}/api/v1`,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'X-Database': getDbEnv(),
    },
  })
}

// ---- 记账 ----
export async function fetchExpenses(
  page: number,
  pageSize: number,
  filters: ExpenseFilters = {},
): Promise<ExpenseListResponse> {
  const params: Record<string, number | string> = { page, page_size: pageSize }
  if (filters.startDate) params.start_date = filters.startDate
  if (filters.endDate) params.end_date = filters.endDate
  if (filters.categoryL1) params.category_l1 = filters.categoryL1
  if (filters.categoryL2) params.category_l2 = filters.categoryL2
  if (filters.categoryL3) params.category_l3 = filters.categoryL3
  const { data } = await client().get<ExpenseListResponse>('/expenses/', { params })
  return data
}

export async function createExpense(payload: CreateExpensePayload): Promise<Expense> {
  const { data } = await client().post<Expense>('/expenses/', payload)
  return data
}

export async function updateExpense(id: number, payload: UpdateExpensePayload): Promise<Expense> {
  const { data } = await client().put<Expense>(`/expenses/${id}`, payload)
  return data
}

export async function deleteExpense(id: number): Promise<void> {
  await client().delete(`/expenses/${id}`)
}

export async function fetchMultiSummary(): Promise<MultiSummaryResponse> {
  const { data } = await client().get<MultiSummaryResponse>('/expenses/multi_summary')
  return data
}

// ---- 分类树 ----
export async function fetchCategories(): Promise<ExpenseCategory[]> {
  const { data } = await client().get<{ categories: ExpenseCategory[] }>('/expenses/categories')
  return data.categories
}

export async function createCategory(payload: CreateCategoryPayload): Promise<ExpenseCategory> {
  const { data } = await client().post<ExpenseCategory>('/expenses/categories', payload)
  return data
}

export async function updateCategory(id: number, payload: UpdateCategoryPayload): Promise<ExpenseCategory> {
  const { data } = await client().put<ExpenseCategory>(`/expenses/categories/${id}`, payload)
  return data
}

export async function deleteCategory(id: number): Promise<void> {
  await client().delete(`/expenses/categories/${id}`)
}

// ---- 统计 ----
export async function fetchExpenseStats(
  startDate: string,
  endDate: string,
  groupBy: 'none' | 'day' | 'week' | 'month' = 'none',
): Promise<ExpenseStatsResponse> {
  const { data } = await client().get<ExpenseStatsResponse>('/expenses/stats', {
    params: { start_date: startDate, end_date: endDate, group_by: groupBy },
  })
  return data
}
