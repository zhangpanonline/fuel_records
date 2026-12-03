/** fuel 数据层测试 — 验证 MSW fixtures 数据完整、字段对齐后端 schema。 */
import { describe, it, expect } from 'vitest'
import { mockVehicles, mockRecords, mockSummary, mockTimeline } from '@/mocks/fixtures/fuel'

describe('fuel mock fixtures', () => {
  it('车辆数据字段完整', () => {
    expect(mockVehicles.length).toBeGreaterThan(0)
    const v = mockVehicles[0]
    expect(v).toHaveProperty('id')
    expect(v).toHaveProperty('name')
    expect(v).toHaveProperty('initial_mileage')
    expect(v.is_active).toBe(true)
  })

  it('记录数据字段对齐 FuelRecord schema', () => {
    expect(mockRecords.length).toBeGreaterThan(0)
    const r = mockRecords[0]
    for (const field of [
      'id', 'vehicle_id', 'mileage', 'fuel_volume', 'fuel_cost',
      'unit_price', 'is_full_tank', 'is_baseline', 'fuel_consumption',
      'note', 'record_date', 'created_at',
    ]) {
      expect(r).toHaveProperty(field)
    }
  })

  it('统计与记录数据自洽', () => {
    expect(mockSummary.record_count).toBe(mockRecords.length)
    expect(mockSummary.total_fuel_cost).toBe(
      mockRecords.reduce((s, r) => s + r.fuel_cost, 0),
    )
    expect(mockTimeline.items.length).toBeGreaterThan(0)
  })
})
