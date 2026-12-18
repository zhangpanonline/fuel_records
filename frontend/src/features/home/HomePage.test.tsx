/** 骨架 smoke 测试 — 验证九宫格首页能渲染、三个真实入口存在。 */
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, it, expect, vi } from 'vitest'
import HomePage from '@/features/home/HomePage'
import { UpdateContext } from '@/app/updateContext'

const triggerCheck = vi.fn().mockResolvedValue({ status: 'latest' })

function renderHome() {
  return render(
    <UpdateContext.Provider value={{ triggerCheck }}>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </UpdateContext.Provider>,
  )
}

describe('HomePage 九宫格', () => {
  it('渲染三个真实领域入口', () => {
    renderHome()
    expect(screen.getByText('记账')).toBeInTheDocument()
    expect(screen.getByText('油耗')).toBeInTheDocument()
    expect(screen.getByText('ETH')).toBeInTheDocument()
  })

  it('进入首页时触发更新检查', () => {
    triggerCheck.mockClear()
    renderHome()
    expect(triggerCheck).toHaveBeenCalledTimes(1)
  })

  it('渲染九个格子', () => {
    const { container } = renderHome()
    // 3 个真实格子 + 6 个占位格（不含顶栏齿轮）
    expect(container.querySelectorAll('[data-home-cell]')).toHaveLength(9)
    expect(container.querySelectorAll('button[data-home-cell]')).toHaveLength(3)
  })
})
