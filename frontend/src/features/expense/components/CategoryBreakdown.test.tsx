/** 分类占比树测试：默认只显示一级，点开逐级展开，百分比按占父级。 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import CategoryBreakdown from './CategoryBreakdown'
import { buildBreakdownTree, type BreakdownNode } from '../expenseUtils'
import type { BreakdownItem } from '../types'

const items: BreakdownItem[] = [
  { category_l1: '餐饮', category_l2: '正餐', category_l3: '外卖', total: 45, percentage: null },
  { category_l1: '餐饮', category_l2: '正餐', category_l3: '堂食', total: 38, percentage: null },
  { category_l1: '餐饮', category_l2: '早餐', category_l3: null, total: 37, percentage: null },
  { category_l1: '交通', category_l2: '加油', category_l3: null, total: 300, percentage: null },
]
const tree: BreakdownNode[] = buildBreakdownTree(items, 420)

describe('CategoryBreakdown', () => {
  it('默认只渲染一级，父级百分比按占总额', () => {
    render(<CategoryBreakdown nodes={tree} total={420} />)
    expect(screen.getByText(/餐饮/)).toBeInTheDocument()
    expect(screen.getByText(/交通/)).toBeInTheDocument()
    // 二级/三级默认不出现
    expect(screen.queryByText(/正餐/)).not.toBeInTheDocument()
    expect(screen.queryByText(/外卖/)).not.toBeInTheDocument()
    // 餐饮 120 / 420 = 28.6%
    expect(screen.getByText(/¥120.00 · 28.6%/)).toBeInTheDocument()
  })

  it('点一级展开二级，再点二级展开三级', async () => {
    const user = userEvent.setup()
    render(<CategoryBreakdown nodes={tree} total={420} />)
    const dining = screen.getByRole('button', { name: /餐饮/ })
    await user.click(dining)
    expect(screen.getByText(/正餐/)).toBeInTheDocument()
    expect(screen.getByText(/早餐/)).toBeInTheDocument()
    // 正餐 83 / 餐饮 120 = 69.2%（占父级，非占总额）
    expect(screen.getByText(/¥83.00 · 69.2%/)).toBeInTheDocument()
    expect(screen.queryByText(/外卖/)).not.toBeInTheDocument()

    const zhengcan = screen.getByRole('button', { name: /正餐/ })
    await user.click(zhengcan)
    expect(screen.getByText(/外卖/)).toBeInTheDocument()
    expect(screen.getByText(/堂食/)).toBeInTheDocument()
    // 外卖 45 / 正餐 83 = 54.2%
    expect(within(screen.getByRole('button', { name: /外卖/ })).getByText(/54.2%/)).toBeInTheDocument()
  })

  it('无子节点的一级行不可展开', () => {
    const leafOnly: BreakdownNode[] = buildBreakdownTree(
      [{ category_l1: '其他', category_l2: null, category_l3: null, total: 10, percentage: null }],
      10,
    )
    render(<CategoryBreakdown nodes={leafOnly} total={10} />)
    expect(screen.getByRole('button', { name: /其他/ })).toBeDisabled()
  })
})
