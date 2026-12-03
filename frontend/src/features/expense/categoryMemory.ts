/**
 * 分类选择记忆 — localStorage 持久化（照搬 v1 语义，key 改用 name 路径）。
 * v2 的数据流只有 name 三元组（Expense.category_l1/2/3），不存 id，故用 name 路径做 key。
 * 三个用途：选中即记 last、新建 +1、删除 -1、最近 7 天 Top 8 常用。
 */
import type { ExpenseCategory } from './types'
import type { CategoryValue } from './components/CategoryPicker'
import { flattenCategories } from './expenseUtils'

const LAST_KEY = 'expense_last_category'
const FREQ_KEY = 'expense_category_counts'
const TOP_N = 8
const RECENT_DAYS = 7

interface FreqEntry {
  count: number
  last_used: string
}

type Counts = Record<string, FreqEntry>

function makeKey(v: CategoryValue): string {
  return `${v.l1}|${v.l2}|${v.l3}`
}

function parseCounts(): Counts {
  try {
    const raw = localStorage.getItem(FREQ_KEY)
    return raw ? (JSON.parse(raw) as Counts) : {}
  } catch {
    return {}
  }
}

function saveCounts(counts: Counts): void {
  localStorage.setItem(FREQ_KEY, JSON.stringify(counts))
}

/** 记住上次选中的分类（下次打开选择器回填） */
export function recordCategorySelected(v: CategoryValue): void {
  if (!v.l1) return
  localStorage.setItem(LAST_KEY, JSON.stringify(v))
}

/** 读回上次选中的分类 */
export function readLastSelection(): CategoryValue | null {
  try {
    const raw = localStorage.getItem(LAST_KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as CategoryValue
    return typeof v.l1 === 'string' ? v : null
  } catch {
    return null
  }
}

/** 新建记账成功后给该分类计数 +1 */
export function incrementCategoryCount(v: CategoryValue): void {
  if (!v.l1) return
  const counts = parseCounts()
  const key = makeKey(v)
  const entry = counts[key] ?? { count: 0, last_used: '' }
  entry.count += 1
  entry.last_used = new Date().toISOString().slice(0, 10)
  counts[key] = entry
  saveCounts(counts)
}

/** 删除记账成功后给该分类计数 -1（归零即删条目） */
export function decrementCategoryCount(v: CategoryValue): void {
  if (!v.l1) return
  const counts = parseCounts()
  const key = makeKey(v)
  if (!counts[key]) return
  counts[key].count -= 1
  if (counts[key].count <= 0) delete counts[key]
  saveCounts(counts)
}

/** 扁平化树里所有「可选终点」路径（复用领域纯函数，任意层级都可为终点） */
export function flattenTree(tree: ExpenseCategory[]): CategoryValue[] {
  return flattenCategories(tree).map(({ path: [l1, l2, l3] }) => ({ l1, l2, l3 }))
}

/** 最近 7 天内按使用次数排序的高频分类（Top 8），顺带懒清理过期条目 */
export function getFrequentCategories(tree: ExpenseCategory[]): CategoryValue[] {
  const counts = parseCounts()
  const entries = Object.entries(counts)
  if (entries.length === 0) return []

  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - RECENT_DAYS)
  const cutoffStr = cutoff.toISOString().slice(0, 10)

  const valid = entries.filter(([key, entry]) => {
    if (entry.last_used < cutoffStr) {
      delete counts[key]
      return false
    }
    return true
  })
  if (valid.length !== entries.length) saveCounts(counts)

  const paths = flattenTree(tree)
  return valid
    .sort((a, b) => b[1].count - a[1].count)
    .map(([key]) => {
      const [l1, l2 = '', l3 = ''] = key.split('|')
      return paths.find((p) => p.l1 === l1 && p.l2 === l2 && p.l3 === l3) ?? null
    })
    .filter((v): v is CategoryValue => v !== null)
    .slice(0, TOP_N)
}
