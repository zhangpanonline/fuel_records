import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import ExpenseSummaryCards from './ExpenseSummaryCards'
import type { MultiSummaryResponse } from '../types'

const data: MultiSummaryResponse = {
  current_year: 100.5,
  current_month: 20.25,
  current_week: 5,
  recent_year: 400,
  recent_month: 60,
  recent_week: 10,
}

function renderCards(d: MultiSummaryResponse | null = data) {
  return render(
    <MemoryRouter>
      <ExpenseSummaryCards data={d} />
    </MemoryRouter>,
  )
}

describe('ExpenseSummaryCards', () => {
  it('渲染 6 张卡，标签与 v1 一致', () => {
    renderCards()
    for (const label of ['当年', '当月', '当周', '近一年', '近一月', '近一周']) {
      expect(screen.getByText(label)).toBeTruthy()
    }
  })

  it('金额保留两位小数', () => {
    renderCards()
    expect(screen.getByText('¥100.50')).toBeTruthy()
    expect(screen.getByText('¥20.25')).toBeTruthy()
    expect(screen.getByText('¥60.00')).toBeTruthy()
  })

  it('数据未加载时 6 张卡都显示 ¥0.00', () => {
    renderCards(null)
    expect(screen.getAllByText('¥0.00')).toHaveLength(6)
  })

  it('每张卡带 period 参数指向统计页', () => {
    renderCards()
    expect(screen.getByLabelText('查看当月统计').getAttribute('href')).toBe('/expense/stats?period=current_month')
    expect(screen.getByLabelText('查看近一周统计').getAttribute('href')).toBe('/expense/stats?period=recent_week')
  })
})
