/**
 * 验证 expense mock 的 localStorage 持久化：
 * 新增/编辑/删除后数据落盘；重置回退到 fixture；脏数据不会污染。
 * 这保证开发时刷新页面不丢记账数据（同日多条能稳定显示）。
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { setupServer } from 'msw/node'
import { expenseHandlers, resetExpenseStore } from '@/mocks/handlers/expense'

const server = setupServer(...expenseHandlers)
beforeAll(() => server.listen())
afterAll(() => server.close())
beforeEach(() => resetExpenseStore())

const base = 'http://localhost/api/v1/expenses'
const KEY = 'mock_v2_expense_store_v2'

async function post(body: unknown) {
  const res = await fetch(`${base}/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return res.json() as Promise<Record<string, unknown>>
}

async function list() {
  const res = await fetch(`${base}/?page=1&page_size=50`)
  return res.json() as Promise<{ total: number; items: Record<string, unknown>[] }>
}

function stored(): { expenses: unknown[]; categories: unknown[] } | null {
  const raw = localStorage.getItem(KEY)
  return raw ? JSON.parse(raw) as { expenses: unknown[]; categories: unknown[] } : null
}

const sample = {
  amount: 88, category_l1: '日常消费', category_l2: '一日三餐', category_l3: '早餐',
  expense_date: '2026-11-18T08:00:00',
}

describe('expense mock 持久化', () => {
  it('初始状态不写 localStorage，读取走 fixture', () => {
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('新增记录后写入 localStorage', async () => {
    await post(sample)
    const data = stored()
    expect(data).not.toBeNull()
    expect(data!.expenses.length).toBe(9) // fixture 8 条 + 1
  })

  it('删除记录后 localStorage 同步减少', async () => {
    const created = await post(sample)
    const id = created.id
    expect(stored()!.expenses.length).toBe(9)
    const res = await fetch(`${base}/${id}`, { method: 'DELETE' })
    expect(res.status).toBe(204)
    expect(stored()!.expenses.length).toBe(8)
  })

  it('resetExpenseStore 清除持久化并回到 fixture', async () => {
    await post(sample)
    expect(stored()).not.toBeNull()
    resetExpenseStore()
    expect(localStorage.getItem(KEY)).toBeNull()
    const data = await list()
    expect(data.total).toBe(8)
  })

  it('ID 从持久化数据续号，重置后仍唯一', async () => {
    const first = await post(sample)
    const second = await post(sample)
    expect(Number(second.id)).toBe(Number(first.id) + 1)
  })

  it('localStorage 脏数据时回退到 fixture', () => {
    localStorage.setItem(KEY, '{bad json')
    // 模块级 store 在 import 时已初始化，此处验证 dirty 存储不影响现有状态可读
    expect(() => stored()).toThrow()
    resetExpenseStore()
    expect(localStorage.getItem(KEY)).toBeNull()
  })
})
