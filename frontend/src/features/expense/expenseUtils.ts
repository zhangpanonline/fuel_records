/** expense 领域纯函数：分类树遍历、日期工具。便于单测。 */
import type { BreakdownItem, ExpenseCategory } from './types'

/** 分类层级上限（含）——前端页面与 mock 接口共用，阶段三后端按此校验 */
export const MAX_CATEGORY_LEVEL = 3

/** 树节点 + 祖先路径，供分类选择器的扁平列表用 */
export interface FlatCategory {
  node: ExpenseCategory
  path: [string, string, string] // l1, l2, l3 名称
}

/** 把三级分类树压平成「叶子/可选节点」列表，每项带完整三级路径 */
export function flattenCategories(tree: ExpenseCategory[]): FlatCategory[] {
  const result: FlatCategory[] = []
  for (const l1 of tree) {
    if (l1.children.length === 0) {
      result.push({ node: l1, path: [l1.name, '', ''] })
      continue
    }
    for (const l2 of l1.children) {
      if (l2.children.length === 0) {
        result.push({ node: l2, path: [l1.name, l2.name, ''] })
        continue
      }
      for (const l3 of l2.children) {
        result.push({ node: l3, path: [l1.name, l2.name, l3.name] })
      }
    }
  }
  return result
}

/** 在树中按 id 找节点 */
export function findCategory(tree: ExpenseCategory[], id: number): ExpenseCategory | undefined {
  for (const c of tree) {
    if (c.id === id) return c
    const found = findCategory(c.children, id)
    if (found) return found
  }
}

/** 统计树里的节点总数 */
export function countCategories(tree: ExpenseCategory[]): number {
  return tree.reduce((sum, c) => sum + 1 + countCategories(c.children), 0)
}

export function fmtDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** 从 ISO 字符串取 HH:MM；旧数据可能只有日期或时段不足，统一回退 00:00 */
export function timePartOf(iso: string): string {
  return iso.length >= 16 ? iso.slice(11, 16) : '00:00'
}

/** 六张摘要卡的周期 key，与后端 multi_summary 字段名一致 */
export type SummaryPeriodKey =
  | 'current_year' | 'current_month' | 'current_week'
  | 'recent_year' | 'recent_month' | 'recent_week'

/** 统计区间（YYYY-MM-DD 闭区间，含首尾） */
export interface DateRange {
  start: string
  end: string
}

/** 目标年月的「同日」若不存在则 clamp 到月末，再 +1 天（契约 §3.3 的边界要求） */
function nextDayFromClamped(year: number, month: number, day: number): string {
  const lastDay = new Date(year, month, 0).getDate() // month 为 1-based，第 0 天即本月最后一天
  const d = new Date(year, month - 1, Math.min(day, lastDay))
  d.setDate(d.getDate() + 1)
  return fmtDate(d)
}

/**
 * 六卡周期 → 统计区间，口径对齐 SPEC/FRONTEND_API_CONTRACT.md §3.3。
 * 前端这一个函数同时供：六卡跳转带参、统计页预设按钮，保证数字与区间同源。
 */
export function summaryPeriodRange(key: SummaryPeriodKey, today = new Date()): DateRange {
  const y = today.getFullYear()
  const m = today.getMonth() + 1
  const d = today.getDate()
  const end = fmtDate(today)
  switch (key) {
    case 'current_year':
      return { start: `${y}-01-01`, end }
    case 'current_month':
      return { start: `${y}-${String(m).padStart(2, '0')}-01`, end }
    case 'current_week': {
      const offset = (today.getDay() + 6) % 7 // 周一为一周起点
      const mon = new Date(today)
      mon.setDate(mon.getDate() - offset)
      return { start: fmtDate(mon), end }
    }
    case 'recent_year':
      return { start: nextDayFromClamped(y - 1, m, d), end }
    case 'recent_month': {
      const py = m === 1 ? y - 1 : y
      const pm = m === 1 ? 12 : m - 1
      return { start: nextDayFromClamped(py, pm, d), end }
    }
    case 'recent_week': {
      const s = new Date(today)
      s.setDate(s.getDate() - 6) // 上周同天 +1 天 == 今天 -6 天，共 7 个自然日含今天
      return { start: fmtDate(s), end }
    }
  }
}

/** 分类占比树节点：amount 为该分类在所选区间的合计，percent 为占直接父节点的比例 */
export interface BreakdownNode {
  name: string
  amount: number
  percent: number
  children: BreakdownNode[]
}

/**
 * 把后端 category_breakdown 聚合成三级占比树。
 * - 每级金额 = 该级所有叶子之和（所以父节点金额 >= 子节点之和）
 * - 每级 percent = 本级金额 ÷ 直接父级金额（一级为 ÷ 总金额）
 * - ⚠️ 输入必须是「纯叶子路径」：每条账按其最细分类出现一次，l2/l3 为 null 表示该账只记到这一级。
 *   不可传 v1 的 ROLLUP 汇总行（一级汇总=子级之和），否则父级会被重复累加。阶段三后端注意。
 */
export function buildBreakdownTree(items: BreakdownItem[], totalAmount: number): BreakdownNode[] {
  const acc = new Map<string, { amount: number; children: Map<string, { amount: number; children: Map<string, number> }> }>()
  for (const b of items) {
    const l1 = b.category_l1 || '未分类'
    let a = acc.get(l1)
    if (!a) { a = { amount: 0, children: new Map() }; acc.set(l1, a) }
    a.amount += b.total
    if (!b.category_l2) continue
    let bNode = a.children.get(b.category_l2)
    if (!bNode) { bNode = { amount: 0, children: new Map() }; a.children.set(b.category_l2, bNode) }
    bNode.amount += b.total
    if (!b.category_l3) continue
    bNode.children.set(b.category_l3, (bNode.children.get(b.category_l3) ?? 0) + b.total)
  }
  const pct = (amount: number, parent: number) => parent > 0 ? Math.round((amount / parent) * 1000) / 10 : 0
  const round = (n: number) => Math.round(n * 100) / 100
  return [...acc.entries()]
    .map(([name, a]) => ({
      name, amount: round(a.amount), percent: pct(a.amount, totalAmount),
      children: [...a.children.entries()]
        .map(([l2, b]) => ({
          name: l2, amount: round(b.amount), percent: pct(b.amount, a.amount),
          children: [...b.children.entries()]
            .map(([l3, amount]) => ({ name: l3, amount: round(amount), percent: pct(amount, b.amount), children: [] }))
            .sort((x, y) => y.amount - x.amount),
        }))
        .sort((x, y) => y.amount - x.amount),
    }))
    .sort((x, y) => y.amount - x.amount)
}

/** 按区间跨度推断趋势图粒度：短区间按天、中等按周、长区间按月 */
export function inferGroupBy(range: DateRange): 'day' | 'week' | 'month' {
  const days = Math.round((Date.parse(range.end) - Date.parse(range.start)) / 86_400_000) + 1
  if (days <= 31) return 'day'
  if (days <= 180) return 'week'
  return 'month'
}

/** 把闭区间等长前移一段，得到上一周期区间，用于统计页算环比 */
export function previousRange(range: DateRange): DateRange {
  const span = Math.round((Date.parse(range.end) - Date.parse(range.start)) / 86_400_000) + 1
  const prevEnd = new Date(`${range.start}T00:00:00`)
  prevEnd.setDate(prevEnd.getDate() - 1)
  const prevStart = new Date(prevEnd)
  prevStart.setDate(prevStart.getDate() - span + 1)
  return { start: fmtDate(prevStart), end: fmtDate(prevEnd) }
}
