/**
 * fuel 领域数据 hooks — 用 TanStack Query 替代 v1 手写 Context。
 *
 * 对比 v1 FuelDataContext（198 行）：
 * - loading / error → query.isPending / query.error，框架自动管
 * - 竞态（快速切车）→ queryKey 变化时框架自动丢弃旧请求结果
 * - 缓存与失效 → invalidateQueries 一行搞定，不用手动 refresh
 * - 分页追加 → useInfiniteQuery 原生支持
 */
import {
  useQuery,
  useMutation,
  useInfiniteQuery,
  useQueryClient,
  keepPreviousData,
} from '@tanstack/react-query'
import * as api from './api'
import type { RecordFilters, CreateRecordPayload, UpdateRecordPayload, CreateVehiclePayload } from './types'

const PAGE_SIZE = 20

/** queryKey 集中管理：key 变 = 缓存失效，这是 Query 的核心机制 */
export const fuelKeys = {
  all: ['fuel'] as const,
  vehicles: () => [...fuelKeys.all, 'vehicles'] as const,
  records: (filters: RecordFilters) => [...fuelKeys.all, 'records', filters] as const,
  summary: (vehicleId: number, range: string) => [...fuelKeys.all, 'summary', vehicleId, range] as const,
  timeline: (vehicleId: number, groupBy: string, range: string) => [...fuelKeys.all, 'timeline', vehicleId, groupBy, range] as const,
  monthly: (vehicleId: number, range: string) => [...fuelKeys.all, 'monthly', vehicleId, range] as const,
}

// ---- 查询 ----
export function useVehicles() {
  return useQuery({
    queryKey: fuelKeys.vehicles(),
    queryFn: api.fetchVehicles,
  })
}

export function useRecords(filters: RecordFilters) {
  return useInfiniteQuery({
    queryKey: fuelKeys.records(filters),
    queryFn: ({ pageParam }) => api.fetchRecords(pageParam, PAGE_SIZE, filters),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.page * lastPage.page_size < lastPage.total ? lastPage.page + 1 : undefined,
    placeholderData: keepPreviousData, // 切筛选时保留旧数据，避免闪烁
  })
}

/** 日期范围：把两端拼成一个字符串作为 queryKey 的一部分，范围一变即重新请求 */
type DateRange = { start?: string; end?: string }
const rangeKey = (r: DateRange) => `${r.start ?? ''}~${r.end ?? ''}`

export function useSummary(vehicleId: number | null, range: DateRange = {}) {
  return useQuery({
    queryKey: fuelKeys.summary(vehicleId ?? 0, rangeKey(range)),
    queryFn: () => api.fetchSummary(vehicleId!, range.start, range.end),
    enabled: vehicleId !== null, // 没有车时不发请求
  })
}

export function useTimeline(
  vehicleId: number | null,
  groupBy: 'day' | 'week' | 'month',
  range: DateRange = {},
) {
  return useQuery({
    queryKey: fuelKeys.timeline(vehicleId ?? 0, groupBy, rangeKey(range)),
    queryFn: () => api.fetchTimeline(vehicleId!, groupBy, range.start, range.end),
    enabled: vehicleId !== null,
  })
}

export function useMonthly(vehicleId: number | null, range: DateRange = {}) {
  return useQuery({
    queryKey: fuelKeys.monthly(vehicleId ?? 0, rangeKey(range)),
    queryFn: () => api.fetchMonthly(vehicleId!, range.start, range.end),
    enabled: vehicleId !== null,
  })
}

// ---- 变更：成功后让相关查询失效，自动重新拉取（替代 v1 手动 refreshRecords） ----
function useInvalidateFuel() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: fuelKeys.all })
  }
}

export function useCreateRecord() {
  const invalidate = useInvalidateFuel()
  return useMutation({
    mutationFn: (payload: CreateRecordPayload) => api.createRecord(payload),
    onSuccess: invalidate,
  })
}

export function useUpdateRecord() {
  const invalidate = useInvalidateFuel()
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateRecordPayload }) =>
      api.updateRecord(id, payload),
    onSuccess: invalidate,
  })
}

export function useDeleteRecord() {
  const invalidate = useInvalidateFuel()
  return useMutation({
    mutationFn: (id: number) => api.deleteRecord(id),
    onSuccess: invalidate,
  })
}

export function useCreateVehicle() {
  const invalidate = useInvalidateFuel()
  return useMutation({
    mutationFn: (payload: CreateVehiclePayload) => api.createVehicle(payload),
    onSuccess: invalidate,
  })
}
