import { describe, it, expect } from 'vitest'
import { autoGroupBy, fillGaps, periodLabel } from './statsUtils'
import type { TimelineItem } from './types'

const item = (period: string, cost: number): TimelineItem => ({
  period, count: 1, total_volume: 10, total_cost: cost, avg_consumption: 7.5,
})

describe('autoGroupBy', () => {
  it('跨度 ≤14 天按日，≤90 天按周，否则按月', () => {
    expect(autoGroupBy('2026-11-01', '2026-11-10')).toBe('day')
    expect(autoGroupBy('2026-11-01', '2026-12-15')).toBe('week')
    expect(autoGroupBy('2026-01-01', '2026-12-31')).toBe('month')
  })
})

describe('fillGaps', () => {
  it('按日补齐缺失日期，保留已有项数据', () => {
    const result = fillGaps([item('2026-11-02', 300)], 'day', '2026-11-01', '2026-11-03')
    expect(result.map((i) => i.period)).toEqual(['2026-11-01', '2026-11-02', '2026-11-03'])
    expect(result[0].count).toBe(0) // 补的空项
    expect(result[1].total_cost).toBe(300) // 原有项
  })

  it('按月补齐跨年月份', () => {
    const result = fillGaps([], 'month', '2026-12-01', '2027-02-28')
    expect(result.map((i) => i.period)).toEqual(['2026-12', '2027-01', '2027-02'])
  })

  it('周补缺的 period 是周一日期，与 mock handler 规则一致', () => {
    // 2026-11-05 是周四，其所在周的周一是 11-02
    const result = fillGaps([item('2026-11-02', 300)], 'week', '2026-11-02', '2026-11-09')
    expect(result.map((i) => i.period)).toEqual(['2026-11-02', '2026-11-09'])
    expect(result[0].total_cost).toBe(300)
  })
})

describe('periodLabel', () => {
  it('按粒度生成简洁的轴标签', () => {
    expect(periodLabel('2026-11-05', 'day')).toBe('11-05')
    expect(periodLabel('2026-11-02', 'week')).toBe('11-02 周')
    expect(periodLabel('2026-11', 'month')).toBe('11月')
  })
})
