/** fuel 领域 mock 假数据 */
import type { FuelRecord, Vehicle, SummaryStats, TimelineStats } from '@fuel/types'

export const mockVehicles: Vehicle[] = [
  {
    id: 1,
    user_id: 1,
    name: '我的车',
    plate: '沪A·12345',
    initial_mileage: 12000,
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
  },
]

function makeRecord(id: number, day: number, mileage: number): FuelRecord {
  return {
    id,
    user_id: 1,
    vehicle_id: 1,
    mileage,
    fuel_volume: 38.5,
    fuel_cost: 300,
    unit_price: 7.79,
    is_full_tank: true,
    is_baseline: false,
    fuel_consumption: 7.8,
    note: '',
    record_date: `2026-11-${String(day).padStart(2, '0')}T09:30:00`,
    created_at: `2026-11-${String(day).padStart(2, '0')}T09:30:00Z`,
  }
}

export const mockRecords: FuelRecord[] = [
  makeRecord(3, 15, 12500),
  makeRecord(2, 10, 12000),
  makeRecord(1, 5, 11500),
]

export const mockSummary: SummaryStats = {
  record_count: 3,
  total_mileage: 12500,
  total_fuel_volume: 115.5,
  total_fuel_cost: 900,
  avg_consumption: 7.8,
  avg_unit_price: 7.79,
}

export const mockTimeline: TimelineStats = {
  items: [
    { period: '2026-11-05', count: 1, total_volume: 38.5, total_cost: 300, avg_consumption: 7.8 },
    { period: '2026-11-10', count: 1, total_volume: 38.5, total_cost: 300, avg_consumption: 7.8 },
    { period: '2026-11-15', count: 1, total_volume: 38.5, total_cost: 300, avg_consumption: 7.8 },
  ],
}
