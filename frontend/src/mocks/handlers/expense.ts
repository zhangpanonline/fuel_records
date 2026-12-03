/**
 * expense 领域 MSW handlers — 拦截 /api/v1/expenses* 请求。
 * 记账 CRUD + 分类树递归增删 + 统计实时聚合；状态持久化到 localStorage（刷新不丢）。
 */
import { http, HttpResponse, delay } from 'msw'
import type {
  Expense,
  CreateExpensePayload,
  UpdateExpensePayload,
  ExpenseCategory,
  CreateCategoryPayload,
  UpdateCategoryPayload,
  BreakdownItem,
} from '@expense/types'
import { MAX_CATEGORY_LEVEL } from '@expense/expenseUtils'
import { mockCategories, mockExpenses, mockMultiSummary } from '../fixtures/expense'
import { loadMock, saveMock, clearMock } from '../persist'

/** 持久化状态形状：记账记录 + 分类树 */
interface ExpenseStore {
  expenses: Expense[]
  categories: ExpenseCategory[]
}

// v2：2026-11-18 分类树换成真实后端快照、假账分类路径对齐；升版本号让旧快照自动作废
const STORE_KEY = 'expense_store_v2'

function freshStore(): ExpenseStore {
  return {
    expenses: structuredClone(mockExpenses),
    categories: structuredClone(mockCategories),
  }
}

/** 启动时恢复；形状不对（旧版本脏数据）则回退到 fixture */
function restoreStore(): ExpenseStore {
  const saved = loadMock<ExpenseStore>(STORE_KEY, freshStore)
  if (Array.isArray(saved?.expenses) && Array.isArray(saved?.categories)) return saved
  return freshStore()
}

const store = restoreStore()
let expenses = store.expenses
let categories = store.categories
// ID 从恢复的数据续号，避免刷新后与已有记录/分类撞 id
let nextId = Math.max(0, ...expenses.map((e) => e.id)) + 1
let nextCatId = Math.max(0, ...flattenIds(categories)) + 1

/** 每次变更后写回 localStorage */
function persist(): void {
  saveMock(STORE_KEY, { expenses, categories })
}

/** 重置为 fixture 初始数据（测试 / 手动清数据用） */
export function resetExpenseStore(): void {
  const fresh = freshStore()
  expenses = fresh.expenses
  categories = fresh.categories
  nextId = Math.max(0, ...expenses.map((e) => e.id)) + 1
  nextCatId = Math.max(0, ...flattenIds(categories)) + 1
  clearMock(STORE_KEY)
}

const base = '*/api/v1/expenses'

// ---- 分类树递归工具 ----
function flattenIds(tree: ExpenseCategory[]): number[] {
  return tree.flatMap((c) => [c.id, ...flattenIds(c.children)])
}
function mapTree(tree: ExpenseCategory[], fn: (c: ExpenseCategory) => ExpenseCategory): ExpenseCategory[] {
  return tree.map((c) => fn({ ...c, children: mapTree(c.children, fn) }))
}
function insertChild(tree: ExpenseCategory[], parentId: number, child: ExpenseCategory): ExpenseCategory[] {
  return tree.map((c) => {
    if (c.id === parentId) return { ...c, children: [...c.children, child] }
    return { ...c, children: insertChild(c.children, parentId, child) }
  })
}
function removeNode(tree: ExpenseCategory[], id: number): ExpenseCategory[] {
  return tree.filter((c) => c.id !== id).map((c) => ({ ...c, children: removeNode(c.children, id) }))
}
function hasChildren(tree: ExpenseCategory[], id: number): boolean {
  const node = findNode(tree, id)
  return !!node && node.children.length > 0
}
function findNode(tree: ExpenseCategory[], id: number): ExpenseCategory | undefined {
  for (const c of tree) {
    if (c.id === id) return c
    const found = findNode(c.children, id)
    if (found) return found
  }
}

function filterExpenses(url: URL): Expense[] {
  const start = url.searchParams.get('start_date')
  const end = url.searchParams.get('end_date')
  const l1 = url.searchParams.get('category_l1')
  const l2 = url.searchParams.get('category_l2')
  const l3 = url.searchParams.get('category_l3')
  return expenses.filter((e) => {
    const day = e.expense_date.slice(0, 10)
    if (start && day < start) return false
    if (end && day > end) return false
    if (l1 && e.category_l1 !== l1) return false
    if (l2 && e.category_l2 !== l2) return false
    if (l3 && e.category_l3 !== l3) return false
    return true
  })
}

function breakdown(list: Expense[]): BreakdownItem[] {
  const total = list.reduce((s, e) => s + e.amount, 0)
  const map = new Map<string, { l1: string; l2: string | null; l3: string | null; sum: number }>()
  for (const e of list) {
    const key = `${e.category_l1}|${e.category_l2}|${e.category_l3}`
    const entry = map.get(key) ?? { l1: e.category_l1, l2: e.category_l2 || null, l3: e.category_l3 || null, sum: 0 }
    entry.sum += e.amount
    map.set(key, entry)
  }
  return [...map.values()]
    .sort((a, b) => b.sum - a.sum)
    .map((v) => ({
      category_l1: v.l1, category_l2: v.l2, category_l3: v.l3,
      total: v.sum, percentage: total > 0 ? Math.round((v.sum / total) * 1000) / 10 : null,
    }))
}

/** 统计聚合粒度：day 用日期，month 用 YYYY-MM，week 以周一为起点（对齐 fuel 域）。 */
function periodOf(dateStr: string, groupBy: string): string {
  const day = dateStr.slice(0, 10)
  if (groupBy === 'day') return day
  if (groupBy === 'month') return day.slice(0, 7)
  const d = new Date(`${day}T00:00:00`)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return fmtLocalDate(d)
}

function fmtLocalDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const expenseHandlers = [
  // ---- 记账列表/创建 ----
  http.get(`${base}/`, async ({ request }) => {
    await delay(200)
    const url = new URL(request.url)
    const page = Number(url.searchParams.get('page') ?? 1)
    const pageSize = Number(url.searchParams.get('page_size') ?? 20)
    const list = filterExpenses(url)
    const start = (page - 1) * pageSize
    return HttpResponse.json({
      items: [...list].sort((a, b) => b.expense_date.localeCompare(a.expense_date)).slice(start, start + pageSize),
      total: list.length, page, page_size: pageSize,
    })
  }),
  http.post(`${base}/`, async ({ request }) => {
    const body = (await request.json()) as CreateExpensePayload
    const expense: Expense = {
      id: nextId++, ...body, note: body.note ?? null,
      created_at: new Date().toISOString(), updated_at: null,
    }
    expenses = [expense, ...expenses]
    persist()
    return HttpResponse.json(expense, { status: 201 })
  }),
  http.get(`${base}/multi_summary`, async () => {
    await delay(150)
    return HttpResponse.json(mockMultiSummary)
  }),

  // ---- 记账单条 ----
  http.put(`${base}/:id`, async ({ request, params }) => {
    const id = Number(params.id)
    const body = (await request.json()) as UpdateExpensePayload
    let updated: Expense | undefined
    expenses = expenses.map((e) => {
      if (e.id !== id) return e
      updated = { ...e, ...body, updated_at: new Date().toISOString() }
      return updated
    })
    if (updated) persist()
    return updated ? HttpResponse.json(updated) : new HttpResponse(null, { status: 404 })
  }),
  http.delete(`${base}/:id`, ({ params }) => {
    expenses = expenses.filter((e) => e.id !== Number(params.id))
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  // ---- 分类树 ----
  http.get(`${base}/categories`, async () => {
    await delay(150)
    return HttpResponse.json({ categories })
  }),
  http.post(`${base}/categories`, async ({ request }) => {
    const body = (await request.json()) as CreateCategoryPayload
    // 三级上限：父节点已是第三级时拒绝新增子分类
    const parent = body.parent_id ? findNode(categories, body.parent_id) : undefined
    if (parent && parent.level >= MAX_CATEGORY_LEVEL) {
      return HttpResponse.json(
        { detail: `分类最多 ${MAX_CATEGORY_LEVEL} 级，不能再添加子分类` },
        { status: 400 },
      )
    }
    const node: ExpenseCategory = {
      id: nextCatId++, name: body.name,
      level: parent ? parent.level + 1 : 1,
      sort_order: body.sort_order ?? 0, children: [],
    }
    categories = body.parent_id
      ? insertChild(categories, body.parent_id, node)
      : [...categories, node]
    persist()
    return HttpResponse.json(node, { status: 201 })
  }),
  http.put(`${base}/categories/:id`, async ({ request, params }) => {
    const id = Number(params.id)
    const body = (await request.json()) as UpdateCategoryPayload
    categories = mapTree(categories, (c) => c.id === id ? { ...c, ...body } : c)
    const updated = findNode(categories, id)
    if (updated) persist()
    return updated ? HttpResponse.json(updated) : new HttpResponse(null, { status: 404 })
  }),
  http.delete(`${base}/categories/:id`, ({ params }) => {
    const id = Number(params.id)
    if (hasChildren(categories, id)) {
      return HttpResponse.json({ detail: '请先删除子分类' }, { status: 400 })
    }
    categories = removeNode(categories, id)
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  // ---- 统计 ----
  http.get(`${base}/stats`, async ({ request }) => {
    await delay(200)
    const url = new URL(request.url)
    const groupBy = url.searchParams.get('group_by') ?? 'none'
    const list = filterExpenses(url)
    const total = list.reduce((s, e) => s + e.amount, 0)

    if (groupBy !== 'none') {
      const buckets = new Map<string, Expense[]>()
      for (const e of list) {
        const day = e.expense_date.slice(0, 10)
        const period = periodOf(day, groupBy)
        buckets.set(period, [...(buckets.get(period) ?? []), e])
      }
      return HttpResponse.json({
        group_by: groupBy,
        items: [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([period, group]) => ({
          period, total: group.reduce((s, e) => s + e.amount, 0), count: group.length,
          breakdown: breakdown(group),
        })),
      })
    }

    const days = new Set(list.map((e) => e.expense_date.slice(0, 10))).size || 1
    return HttpResponse.json({
      group_by: 'none', total_amount: total, record_count: list.length,
      avg_daily: total / days, category_breakdown: breakdown(list),
    })
  }),
]
