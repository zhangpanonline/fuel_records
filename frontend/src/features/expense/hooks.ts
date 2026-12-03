/**
 * expense 领域数据 hooks — TanStack Query。
 * 与 fuel 域同构：queryKey 集中管理，mutation 成功后 invalidate 让相关查询自动重取。
 */
import {
  useQuery,
  useMutation,
  useInfiniteQuery,
  useQueryClient,
  keepPreviousData,
} from '@tanstack/react-query'
import * as api from './api'
import type {
  ExpenseFilters,
  CreateExpensePayload,
  UpdateExpensePayload,
  CreateCategoryPayload,
  UpdateCategoryPayload,
} from './types'

const PAGE_SIZE = 20

export const expenseKeys = {
  all: ['expense'] as const,
  expenses: (filters: ExpenseFilters) => [...expenseKeys.all, 'expenses', filters] as const,
  categories: () => [...expenseKeys.all, 'categories'] as const,
  multiSummary: () => [...expenseKeys.all, 'multi-summary'] as const,
  stats: (start: string, end: string, groupBy: string) =>
    [...expenseKeys.all, 'stats', start, end, groupBy] as const,
}

// ---- 查询 ----
export function useExpenses(filters: ExpenseFilters) {
  return useInfiniteQuery({
    queryKey: expenseKeys.expenses(filters),
    queryFn: ({ pageParam }) => api.fetchExpenses(pageParam, PAGE_SIZE, filters),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.page_size < last.total ? last.page + 1 : undefined,
    placeholderData: keepPreviousData,
  })
}

export function useCategories() {
  return useQuery({ queryKey: expenseKeys.categories(), queryFn: api.fetchCategories })
}

export function useMultiSummary() {
  return useQuery({ queryKey: expenseKeys.multiSummary(), queryFn: api.fetchMultiSummary })
}

export function useExpenseStats(start: string, end: string, groupBy: 'none' | 'day' | 'week' | 'month') {
  return useQuery({
    queryKey: expenseKeys.stats(start, end, groupBy),
    queryFn: () => api.fetchExpenseStats(start, end, groupBy),
  })
}

// ---- 变更 ----
function useInvalidateExpense() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: expenseKeys.all })
}

function useExpenseMutation<T>(fn: (arg: T) => Promise<unknown>) {
  const invalidate = useInvalidateExpense()
  return useMutation({ mutationFn: fn, onSuccess: invalidate })
}

export function useCreateExpense() {
  return useExpenseMutation((p: CreateExpensePayload) => api.createExpense(p))
}
export function useUpdateExpense() {
  return useExpenseMutation(({ id, payload }: { id: number; payload: UpdateExpensePayload }) =>
    api.updateExpense(id, payload))
}
export function useDeleteExpense() {
  return useExpenseMutation((id: number) => api.deleteExpense(id))
}
export function useCreateCategory() {
  return useExpenseMutation((p: CreateCategoryPayload) => api.createCategory(p))
}
export function useUpdateCategory() {
  return useExpenseMutation(({ id, payload }: { id: number; payload: UpdateCategoryPayload }) =>
    api.updateCategory(id, payload))
}
export function useDeleteCategory() {
  return useExpenseMutation((id: number) => api.deleteCategory(id))
}
