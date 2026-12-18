/** 骨架 smoke 测试 — 验证九宫格首页能渲染、三个真实入口存在。 */
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, it, expect } from 'vitest'
import HomePage from '@/features/home/HomePage'

describe('HomePage 九宫格', () => {
  it('渲染三个真实领域入口', () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    )
    expect(screen.getByText('记账')).toBeInTheDocument()
    expect(screen.getByText('油耗')).toBeInTheDocument()
    expect(screen.getByText('ETH')).toBeInTheDocument()
  })

  it('渲染九个格子', () => {
    const { container } = render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    )
    // 3 个真实格子 + 6 个占位格（不含顶栏齿轮）
    expect(container.querySelectorAll('[data-home-cell]')).toHaveLength(9)
    expect(container.querySelectorAll('button[data-home-cell]')).toHaveLength(3)
  })
})
