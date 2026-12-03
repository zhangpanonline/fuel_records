import { describe, it, expect } from 'vitest'
import { flattenCategories, countCategories, findCategory, timePartOf, summaryPeriodRange, previousRange, inferGroupBy, buildBreakdownTree } from './expenseUtils'
import type { BreakdownItem, ExpenseCategory } from './types'

const tree: ExpenseCategory[] = [
  {
    id: 1, name: '餐饮', level: 1, sort_order: 1, children: [
      { id: 2, name: '早餐', level: 2, sort_order: 1, children: [
        { id: 3, name: '包子', level: 3, sort_order: 1, children: [] },
      ] },
      { id: 4, name: '正餐', level: 2, sort_order: 2, children: [] },
    ],
  },
  { id: 5, name: '交通', level: 1, sort_order: 2, children: [] },
]

describe('flattenCategories', () => {
  it('把树压平成带完整三级路径的列表', () => {
    const flat = flattenCategories(tree)
    expect(flat).toHaveLength(3)
    expect(flat[0].path).toEqual(['餐饮', '早餐', '包子'])
    expect(flat[1].path).toEqual(['餐饮', '正餐', '']) // 二级即终点
    expect(flat[2].path).toEqual(['交通', '', '']) // 一级即终点
  })
})

describe('findCategory / countCategories', () => {
  it('递归查找节点', () => {
    expect(findCategory(tree, 3)?.name).toBe('包子')
    expect(findCategory(tree, 999)).toBeUndefined()
  })
  it('统计节点总数', () => {
    expect(countCategories(tree)).toBe(5)
  })
})

describe('timePartOf', () => {
  it('从完整 ISO 字符串取 HH:MM', () => {
    expect(timePartOf('2026-11-17T08:45:30')).toBe('08:45')
  })
  it('旧数据只有日期时回退 00:00', () => {
    expect(timePartOf('2026-11-17')).toBe('00:00')
  })
  it('空串回退 00:00', () => {
    expect(timePartOf('')).toBe('00:00')
  })
})

describe('summaryPeriodRange（六卡口径，对齐契约 §3.3）', () => {
  // 2026-11-18 是周三
  const today = new Date(2026, 10, 18)
  it('current_* 用自然年/月/周（周一起算）', () => {
    expect(summaryPeriodRange('current_year', today)).toEqual({ start: '2026-01-01', end: '2026-11-18' })
    expect(summaryPeriodRange('current_month', today)).toEqual({ start: '2026-11-01', end: '2026-11-18' })
    expect(summaryPeriodRange('current_week', today)).toEqual({ start: '2026-11-16', end: '2026-11-18' })
  })
  it('recent_* 从上一周期同日 +1 天算到今天', () => {
    expect(summaryPeriodRange('recent_year', today).start).toBe('2025-11-19')
    expect(summaryPeriodRange('recent_month', today).start).toBe('2026-10-19')
    expect(summaryPeriodRange('recent_week', today)).toEqual({ start: '2026-11-12', end: '2026-11-18' })
  })
  it('月末不存在的同日 clamp 到月末再 +1 天', () => {
    // 3/31 的上月是 2 月，无 31 日 → 2/28 +1 = 3/1
    expect(summaryPeriodRange('recent_month', new Date(2026, 2, 31)).start).toBe('2026-03-01')
  })
  it('跨年：1 月的上月是去年 12 月', () => {
    expect(summaryPeriodRange('recent_month', new Date(2026, 0, 15)).start).toBe('2025-12-16')
  })
})

describe('previousRange / inferGroupBy', () => {
  it('把闭区间等长前移', () => {
    expect(previousRange({ start: '2026-11-01', end: '2026-11-18' }))
      .toEqual({ start: '2026-10-14', end: '2026-10-31' })
  })
  it('按跨度推断粒度：短按天、中按周、长按月', () => {
    expect(inferGroupBy({ start: '2026-11-01', end: '2026-11-18' })).toBe('day')
    expect(inferGroupBy({ start: '2026-06-01', end: '2026-11-18' })).toBe('week')
    expect(inferGroupBy({ start: '2025-11-19', end: '2026-11-18' })).toBe('month')
  })
})

const leaf = (l1: string, l2: string | null, l3: string | null, total: number): BreakdownItem =>
  ({ category_l1: l1, category_l2: l2, category_l3: l3, total, percentage: null })

describe('buildBreakdownTree', () => {
  it('按叶子路径聚合成三级，父级金额=子级之和，百分比占直接父级', () => {
    const items = [
      leaf('餐饮', '正餐', '外卖', 45),
      leaf('餐饮', '正餐', '堂食', 38),
      leaf('餐饮', '早餐', '包子', 37),
    ]
    const result = buildBreakdownTree(items, 120)
    expect(result).toHaveLength(1)
    const dining = result[0]
    expect(dining.name).toBe('餐饮')
    expect(dining.amount).toBe(120)
    expect(dining.percent).toBe(100)
    expect(dining.children.map((c) => c.name)).toEqual(['正餐', '早餐'])
    const zhengcan = dining.children[0]
    expect(zhengcan.amount).toBe(83)
    expect(zhengcan.percent).toBe(69.2) // 83/120
    expect(zhengcan.children.map((c) => c.name)).toEqual(['外卖', '堂食'])
    expect(zhengcan.children[0].percent).toBe(54.2) // 45/83
  })

  it('按金额降序排列每一级', () => {
    const items = [leaf('餐饮', '早餐', null, 10), leaf('交通', '加油', null, 200)]
    const result = buildBreakdownTree(items, 210)
    expect(result.map((r) => r.name)).toEqual(['交通', '餐饮'])
  })

  it('只记到一级/二级的记录（l2/l3 为 null）正确归位', () => {
    // 纯叶子口径：l2=null 表示这条账只记到一级；不可传 ROLLUP 汇总行（会双算）
    const items = [leaf('餐饮', null, null, 100), leaf('餐饮', '正餐', null, 40)]
    const result = buildBreakdownTree(items, 140)
    expect(result[0].amount).toBe(140)
    expect(result[0].children).toHaveLength(1)
    expect(result[0].children[0].amount).toBe(40)
  })

  it('空数据返回空树', () => {
    expect(buildBreakdownTree([], 0)).toEqual([])
  })
})
