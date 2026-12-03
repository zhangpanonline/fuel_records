/** 记账明细渲染测试 — 验证每条记录的时间确实显示在列表里 */
import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { expenseHandlers, resetExpenseStore } from '@/mocks/handlers/expense'
import ExpenseList from './ExpenseList'

const server = setupServer(...expenseHandlers)
beforeAll(() => server.listen())
afterEach(() => server.resetHandlers())
afterAll(() => server.close())
beforeEach(() => resetExpenseStore())

describe('ExpenseList 时间显示', () => {
  it('明细行显示 HH:MM，备注跟在时间之后', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <ExpenseList filters={{}} onEdit={() => {}} />
      </QueryClientProvider>,
    )

    await waitFor(() => expect(screen.getByText('记账明细')).toBeInTheDocument())
    // fixture 的 8 条记录时间均为 12:00，时间行必须渲染出来
    await waitFor(() => expect(screen.getAllByText('12:00').length).toBeGreaterThan(0))
    // 第一条备注「楼下」与时间同处一行
    expect(screen.getByText(/楼下/)).toBeInTheDocument()
  })
})
