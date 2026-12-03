/** 统计页纯函数：日期工具 + 时间线补缺。放这里便于单独测试。 */
import type { TimelineItem } from './types'

export type GroupBy = 'day' | 'week' | 'month'

export function fmtDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function daysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return fmtDate(d)
}

function daysBetween(a: string, b: string): number {
  return Math.ceil(Math.abs(new Date(b).getTime() - new Date(a).getTime()) / 86400000)
}

/** 按跨度自动选聚合粒度：≤14 天按日，≤90 天按周，否则按月 */
export function autoGroupBy(start: string, end: string): GroupBy {
  const span = daysBetween(start, end)
  if (span <= 14) return 'day'
  if (span <= 90) return 'week'
  return 'month'
}

export const GROUP_LABELS: Record<GroupBy, string> = {
  day: '每日油耗趋势',
  week: '每周油耗趋势',
  month: '月度油耗趋势',
}

export const PERIODS = [
  { key: 'year', label: '近一年', days: 365 },
  { key: 'quarter', label: '近三月', days: 90 },
  { key: 'month', label: '近一月', days: 30 },
  { key: 'week', label: '近一周', days: 7 },
] as const

/**
 * 补齐日期范围内缺失的时间点，让折线连续。
 * week 的 period 规则与 mock handler 一致（周一日期）。
 */
export function fillGaps(
  items: TimelineItem[],
  groupBy: GroupBy,
  start: string,
  end: string,
): TimelineItem[] {
  const map = new Map(items.map((i) => [i.period, i]))
  const result: TimelineItem[] = []
  const empty = (period: string): TimelineItem => ({
    period, count: 0, total_volume: 0, total_cost: 0, avg_consumption: null,
  })

  const cur = new Date(`${start}T00:00:00`)
  const last = new Date(`${end}T00:00:00`)

  if (groupBy === 'day') {
    while (cur <= last) {
      const p = fmtDate(cur)
      result.push(map.get(p) ?? empty(p))
      cur.setDate(cur.getDate() + 1)
    }
  } else if (groupBy === 'week') {
    while (cur <= last) {
      const offset = (cur.getDay() + 6) % 7 // 归一到周一
      const monday = new Date(cur)
      monday.setDate(monday.getDate() - offset)
      const p = fmtDate(monday)
      result.push(map.get(p) ?? empty(p))
      cur.setDate(cur.getDate() + 7)
    }
  } else {
    let y = cur.getFullYear()
    let m = cur.getMonth() + 1
    const ey = last.getFullYear()
    const em = last.getMonth() + 1
    while (y < ey || (y === ey && m <= em)) {
      const p = `${y}-${String(m).padStart(2, '0')}`
      result.push(map.get(p) ?? empty(p))
      m++
      if (m > 12) { m = 1; y++ }
    }
  }
  return result
}

/** 图表 X 轴标签：day 显示 MM-DD，week 显示 MM-DD 周，month 显示 N月 */
export function periodLabel(period: string, groupBy: GroupBy): string {
  if (groupBy === 'month') return `${parseInt(period.slice(5), 10)}月`
  if (groupBy === 'week') return `${period.slice(5)} 周`
  return period.slice(5)
}
