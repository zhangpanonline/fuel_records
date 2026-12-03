/**
 * 验证加油记录油价（unit_price）的派生契约：
 * POST 按 金额/油量 计算，PUT 改金额或油量后重算，避免列表展示旧值。
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { setupServer } from 'msw/node'
import { fuelHandlers } from '@/mocks/handlers/fuel'
import { mockVehicles } from '@/mocks/fixtures/fuel'

const server = setupServer(...fuelHandlers)
beforeAll(() => server.listen())
afterAll(() => server.close())

const base = 'http://localhost/api/v1'
const vehicleId = mockVehicles[0].id

async function post(path: string, body: unknown) {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: await res.json() as Record<string, unknown> }
}

async function put(path: string, body: unknown) {
  const res = await fetch(`${base}${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: await res.json() as Record<string, unknown> }
}

describe('加油记录油价派生契约', () => {
  it('新建记录按 fuel_cost / fuel_volume 算出 unit_price', async () => {
    const { status, body } = await post('/records/', {
      vehicle_id: vehicleId, mileage: 1000, fuel_volume: 30, fuel_cost: 240,
      record_date: '2026-11-18T09:00:00',
    })
    expect(status).toBe(201)
    expect(body.unit_price).toBeCloseTo(8, 5)
  })

  it('编辑金额后 unit_price 重算，不再是旧值', async () => {
    const created = await post('/records/', {
      vehicle_id: vehicleId, mileage: 2000, fuel_volume: 20, fuel_cost: 150,
      record_date: '2026-11-18T10:00:00',
    })
    const id = created.body.id
    expect(created.body.unit_price).toBeCloseTo(7.5, 5)

    const edited = await put(`/records/${id}`, { fuel_cost: 180 })
    expect(edited.body.unit_price).toBeCloseTo(9, 5)
  })

  it('编辑油量后 unit_price 重算', async () => {
    const created = await post('/records/', {
      vehicle_id: vehicleId, mileage: 3000, fuel_volume: 10, fuel_cost: 80,
      record_date: '2026-11-18T11:00:00',
    })
    const edited = await put(`/records/${created.body.id}`, { fuel_volume: 20 })
    // 金额保持 80，油量翻倍 → 单价减半
    expect(edited.body.unit_price).toBeCloseTo(4, 5)
  })

  it('油量为 0 时 unit_price 为 null（除零保护）', async () => {
    const created = await post('/records/', {
      vehicle_id: vehicleId, mileage: 4000, fuel_volume: 10, fuel_cost: 80,
      record_date: '2026-11-18T12:00:00',
    })
    const edited = await put(`/records/${created.body.id}`, { fuel_volume: 0 })
    expect(edited.body.unit_price).toBeNull()
  })
})
