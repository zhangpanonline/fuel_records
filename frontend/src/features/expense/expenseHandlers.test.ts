/**
 * 验证 expense MSW handlers 的过滤/树操作/统计契约。
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { setupServer } from 'msw/node'
import { expenseHandlers, resetExpenseStore } from '@/mocks/handlers/expense'

const server = setupServer(...expenseHandlers)
beforeAll(() => server.listen())
afterAll(() => server.close())
// 每个用例从 fixture 干净状态开始（mock 现在是持久化的，避免串数据）
beforeEach(() => resetExpenseStore())

const base = 'http://localhost/api/v1/expenses'

async function get(path: string) {
  const res = await fetch(`${base}${path}`)
  return res.json() as Promise<Record<string, unknown>>
}

describe('expense handlers 契约', () => {
  it('记账列表按分类过滤', async () => {
    const all = await get('/?page=1&page_size=50') as { total: number }
    const food = await get('/?page=1&page_size=50&category_l1=日常消费') as { total: number }
    expect(all.total).toBeGreaterThan(0)
    expect(food.total).toBeLessThan(all.total)
  })

  it('分类树返回嵌套结构', async () => {
    const data = await get('/categories') as { categories: { name: string; children: unknown[] }[] }
    expect(data.categories.length).toBeGreaterThan(0)
    expect(data.categories[0].children.length).toBeGreaterThan(0)
  })

  it('统计 group_by=none 返回汇总+占比', async () => {
    const data = await get('/stats?start_date=2026-11-01&end_date=2026-11-30&group_by=none') as {
      total_amount: number
      record_count: number
      category_breakdown: { category_l1: string; total: number }[]
    }
    expect(data.total_amount).toBeGreaterThan(0)
    expect(data.record_count).toBeGreaterThan(0)
    expect(data.category_breakdown.length).toBeGreaterThan(0)
  })

  it('统计 group_by=month 返回按月 items', async () => {
    const data = await get('/stats?start_date=2026-11-01&end_date=2026-11-30&group_by=month') as {
      items: { period: string; total: number }[]
    }
    expect(data.items.length).toBeGreaterThan(0)
    expect(data.items[0].period).toMatch(/^\d{4}-\d{2}$/)
  })

  it('统计 group_by=week 以周一为起点聚合', async () => {
    const data = await get('/stats?start_date=2026-11-01&end_date=2026-11-30&group_by=week') as {
      items: { period: string; total: number }[]
    }
    expect(data.items.length).toBeGreaterThan(0)
    for (const item of data.items) {
      // period 必须是周一：2026-11-16 是周一，11-15 的记录应并到 11-09 那周
      const day = new Date(`${item.period}T00:00:00`).getDay()
      expect(day).toBe(1)
    }
  })

  it('multi_summary 返回多周期字段', async () => {
    const data = await get('/multi_summary')
    for (const k of ['current_year', 'current_month', 'current_week', 'recent_year']) {
      expect(data).toHaveProperty(k)
    }
  })

  it('三级分类下新增子分类被拒绝（400）', async () => {
    // 真实分类树中 id=5「早餐」是 level 3
    const res = await fetch(`${base}/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '四级分类', parent_id: 5 }),
    })
    expect(res.status).toBe(400)
    const body = await res.json() as { detail: string }
    expect(body.detail).toContain('最多 3 级')
  })

  it('二级分类下仍可新增三级子分类（201）', async () => {
    // 真实分类树中 id=4「一日三餐」是 level 2
    const res = await fetch(`${base}/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '新三级', parent_id: 4 }),
    })
    expect(res.status).toBe(201)
    const node = await res.json() as { level: number }
    expect(node.level).toBe(3)
  })
})
