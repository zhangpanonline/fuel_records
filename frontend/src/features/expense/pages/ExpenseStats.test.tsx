/** 统计页测试 — 验证六卡 period 参数解析、结论块、排行条、自适应粒度标题。
 *  Recharts 在 jsdom 下无宽度，这里 mock 成简单 div，只测页面自己的逻辑。 */
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { expenseHandlers, resetExpenseStore } from '@/mocks/handlers/expense'

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  BarChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Bar: () => <div />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  CartesianGrid: () => <div />,
  Tooltip: () => <div />,
}))

import ExpenseStats from './ExpenseStats'

const server = setupServer(...expenseHandlers)
beforeAll(() => server.listen())
afterEach(() => server.resetHandlers())
afterAll(() => server.close())
beforeEach(() => resetExpenseStore())

function renderAt(url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <MemoryRouter initialEntries={[url]}>
      <QueryClientProvider client={qc}>
        <ExpenseStats />
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="path">{location.pathname}</span>
}

/** 模拟从记账页进入统计页，历史栈 = [/expense, /expense/stats] */
function renderWithHistory() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <MemoryRouter initialEntries={['/expense', '/expense/stats']} initialIndex={1}>
      <QueryClientProvider client={qc}>
        <ExpenseStats />
        <LocationProbe />
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

describe('ExpenseStats', () => {
  it('默认按当月区间渲染，显示口径卡与结论块', async () => {
    renderAt('/expense/stats')
    await waitFor(() => expect(screen.getByText('钱花在哪')).toBeInTheDocument())
    expect(screen.getByText('总支出')).toBeInTheDocument()
    expect(screen.getByText('总支出 ÷ 记账天数')).toBeInTheDocument()
    // 当月为短区间 → 按每日趋势
    expect(screen.getByText('每日支出趋势')).toBeInTheDocument()
  })

  it('周期切换按自然/滚动两组展示，自定义区间常驻展开', async () => {
    renderAt('/expense/stats')
    expect(screen.getByText('自然周期')).toBeInTheDocument()
    expect(screen.getByText('滚动周期')).toBeInTheDocument()
    expect(screen.getByText('自定义区间')).toBeInTheDocument()
    for (const label of ['当年', '当月', '当周', '近一年', '近一月', '近一周']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
    }
    // 两个日期输入框无需点击即渲染（常驻，不再有展开/收起按钮）
    expect(document.querySelectorAll('input[type="date"]')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: /自定义/ })).not.toBeInTheDocument()
  })

  it('六卡带 period=current_year 跳进来时选中「当年」且趋势按月', async () => {
    renderAt('/expense/stats?period=current_year')
    await waitFor(() => expect(screen.getByText('钱花在哪')).toBeInTheDocument())
    // 当年为长区间 → 按每月趋势
    expect(screen.getByText('每月支出趋势')).toBeInTheDocument()
  })

  it('自定义 start/end 参数生效，区间文本显示在结论块', async () => {
    renderAt('/expense/stats?start=2026-11-01&end=2026-11-17')
    await waitFor(() => expect(screen.getByText(/2026-11-01 ~ 2026-11-17 共支出/)).toBeInTheDocument())
  })

  it('切换周期不污染历史栈，返回直接回上一页', async () => {
    const user = userEvent.setup()
    renderWithHistory()
    await waitFor(() => expect(screen.getByText('钱花在哪')).toBeInTheDocument())
    // 连续切两次周期（若用 push，历史栈会多两条，返回就退回上一次周期）
    await user.click(screen.getByRole('button', { name: '当年' }))
    await user.click(screen.getByRole('button', { name: '当周' }))
    await user.click(screen.getByLabelText('返回'))
    expect(screen.getByTestId('path').textContent).toBe('/expense')
  })
})
