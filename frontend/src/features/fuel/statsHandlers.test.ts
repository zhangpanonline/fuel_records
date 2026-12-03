/**
 * 验证 MSW 统计接口确实按 vehicle_id / 日期范围过滤。
 * 这是统计页"切时段数据会变"的契约保证——若 handlers 写死返回，这个测试会挂。
 */
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest'
import { setupServer } from 'msw/node'
import { fuelHandlers } from '@/mocks/handlers/fuel'

const server = setupServer(...fuelHandlers)
beforeAll(() => server.listen())
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

const base = 'http://localhost/api/v1'

async function get(path: string) {
  const res = await fetch(`${base}${path}`)
  return res.json() as Promise<Record<string, unknown>>
}

describe('fuel 统计 handlers 的过滤契约', () => {
  it('summary 按日期范围过滤（窄范围记录数更少）', async () => {
    const all = await get('/stats/summary?vehicle_id=1')
    const narrow = await get('/stats/summary?vehicle_id=1&start_date=2026-11-10&end_date=2026-11-16')
    expect(all.record_count).toBeGreaterThan(0)
    expect(Number(narrow.record_count)).toBeLessThan(Number(all.record_count))
  })

  it('summary 按车辆过滤（不存在的车返回 0 条）', async () => {
    const other = await get('/stats/summary?vehicle_id=9999')
    expect(other.record_count).toBe(0)
  })

  it('timeline 的 period 按 group_by 变化', async () => {
    const byDay = await get('/stats/timeline?vehicle_id=1&group_by=day') as { items: { period: string }[] }
    const byMonth = await get('/stats/timeline?vehicle_id=1&group_by=month') as { items: { period: string }[] }
    expect(byDay.items.length).toBeGreaterThan(0)
    expect(byMonth.items.length).toBeGreaterThan(0)
    // 日粒度 period 是完整日期，月粒度是 YYYY-MM
    expect(byDay.items[0].period).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(byMonth.items[0].period).toMatch(/^\d{4}-\d{2}$/)
  })

  it('monthly 返回按月聚合的明细', async () => {
    const data = await get('/stats/monthly?vehicle_id=1') as { months: { period: string; count: number }[] }
    expect(data.months.length).toBeGreaterThan(0)
    expect(data.months[0].period).toMatch(/^\d{4}-\d{2}$/)
    expect(data.months[0].count).toBeGreaterThan(0)
  })
})
