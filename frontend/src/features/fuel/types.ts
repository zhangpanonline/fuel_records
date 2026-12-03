/** fuel 领域类型 — 对齐后端 Pydantic schema（从 v1 api.ts 拆出） */

export interface FuelRecord {
  id: number
  user_id: number | null
  vehicle_id: number | null
  mileage: number
  fuel_volume: number
  fuel_cost: number
  unit_price: number | null
  is_full_tank: boolean
  is_baseline: boolean
  fuel_consumption: number | null
  note: string
  record_date: string
  created_at: string
}

export interface CreateRecordPayload {
  vehicle_id: number
  mileage: number
  fuel_volume: number
  fuel_cost: number
  is_full_tank?: boolean
  note?: string
  record_date?: string
}

export interface UpdateRecordPayload {
  mileage?: number
  fuel_volume?: number
  fuel_cost?: number
  is_full_tank?: boolean
  note?: string
  record_date?: string
}

export interface RecordsResponse {
  total: number
  page: number
  page_size: number
  records: FuelRecord[]
}

export interface Vehicle {
  id: number
  user_id: number
  name: string
  plate: string | null
  initial_mileage: number
  is_active: boolean
  created_at: string
}

export interface CreateVehiclePayload {
  name: string
  plate?: string
  initial_mileage: number
}

// ---- 统计 ----
export interface SummaryStats {
  record_count: number
  total_mileage: number
  total_fuel_volume: number
  total_fuel_cost: number
  avg_consumption: number | null
  avg_unit_price: number | null
}

export interface TimelineItem {
  period: string
  count: number
  total_volume: number
  total_cost: number
  avg_consumption: number | null
}

export interface TimelineStats {
  items: TimelineItem[]
}

export interface MonthlyItem {
  period: string
  count: number
  total_volume: number
  total_cost: number
  avg_consumption: number | null
}

export interface MonthlyStats {
  months: MonthlyItem[]
}

/** 记录列表筛选条件 */
export interface RecordFilters {
  vehicleId?: number
  startDate?: string
  endDate?: string
  isFullTank?: boolean
  note?: string
}
