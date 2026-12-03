/**
 * fuel 领域 API — 纯请求函数，不含任何状态管理。
 * 状态（缓存/loading/竞态）交给 react-query hooks 处理，见 hooks.ts。
 */
import { getBaseUrl, getDbEnv, getToken, createApiClient } from '@/shared/api/client'
// 官方概念：createApiClient 是批 5 的共享工厂，内部挂了信封拆包拦截器
// 当前实现：删掉 import axios（不再自己 create），改用共享工厂；其余 import 不变
import type {
  FuelRecord,
  RecordsResponse,
  CreateRecordPayload,
  UpdateRecordPayload,
  Vehicle,
  CreateVehiclePayload,
  SummaryStats,
  TimelineStats,
  MonthlyStats,
  RecordFilters,
} from './types'

// 官方概念：每次请求重建实例，动态读最新 token/db/baseURL（切换设置后立即生效）
// 当前实现：改用共享工厂并传入原本的 baseURL/headers；拆包拦截器随工厂自动带上，18 处解包点不动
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

// ---- 记录 ----
export async function fetchRecords(
  page: number,
  pageSize: number,
  filters: RecordFilters = {},
): Promise<RecordsResponse> {
  const params: Record<string, number | string | boolean> = { page, page_size: pageSize }
  if (filters.vehicleId !== undefined) params.vehicle_id = filters.vehicleId
  if (filters.startDate) params.start_date = filters.startDate
  if (filters.endDate) params.end_date = filters.endDate
  if (filters.isFullTank !== undefined) params.is_full_tank = filters.isFullTank
  if (filters.note) params.note = filters.note
  const { data } = await client().get<RecordsResponse>('/records/', { params })
  return data
}

export async function createRecord(payload: CreateRecordPayload): Promise<FuelRecord> {
  const { data } = await client().post<FuelRecord>('/records/', payload)
  return data
}

export async function updateRecord(id: number, payload: UpdateRecordPayload): Promise<FuelRecord> {
  const { data } = await client().put<FuelRecord>(`/records/${id}`, payload)
  return data
}

export async function deleteRecord(id: number): Promise<void> {
  await client().delete(`/records/${id}`)
}

// ---- 车辆 ----
export async function fetchVehicles(): Promise<Vehicle[]> {
  const { data } = await client().get<Vehicle[]>('/vehicles/')
  return data
}

export async function createVehicle(payload: CreateVehiclePayload): Promise<Vehicle> {
  const { data } = await client().post<Vehicle>('/vehicles/', payload)
  return data
}

// ---- 统计 ----
export async function fetchSummary(
  vehicleId: number,
  startDate?: string,
  endDate?: string,
): Promise<SummaryStats> {
  const params: Record<string, string | number> = { vehicle_id: vehicleId }
  if (startDate) params.start_date = startDate
  if (endDate) params.end_date = endDate
  const { data } = await client().get<SummaryStats>('/stats/summary', { params })
  return data
}

export async function fetchTimeline(
  vehicleId: number,
  groupBy: 'day' | 'week' | 'month',
  startDate?: string,
  endDate?: string,
): Promise<TimelineStats> {
  const params: Record<string, string | number> = { vehicle_id: vehicleId, group_by: groupBy }
  if (startDate) params.start_date = startDate
  if (endDate) params.end_date = endDate
  const { data } = await client().get<TimelineStats>('/stats/timeline', { params })
  return data
}

export async function fetchMonthly(
  vehicleId: number,
  startDate?: string,
  endDate?: string,
): Promise<MonthlyStats> {
  const params: Record<string, string | number> = { vehicle_id: vehicleId }
  if (startDate) params.start_date = startDate
  if (endDate) params.end_date = endDate
  const { data } = await client().get<MonthlyStats>('/stats/monthly', { params })
  return data
}
