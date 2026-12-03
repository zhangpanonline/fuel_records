/** AppHeader 返回逻辑测试：有历史走后退、直接打开回首页、设置页也有返回键。 */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import AppHeader from './AppHeader'

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="path">{location.pathname}</span>
}

/** 模拟从 /expense 导航到 /expense/stats 后点返回（历史栈里有上一页） */
function renderWithHistory(initial: string[], current: string) {
  return render(
    <MemoryRouter initialEntries={initial} initialIndex={initial.indexOf(current)}>
      <AppHeader title="支出统计" />
      <LocationProbe />
    </MemoryRouter>,
  )
}

describe('AppHeader 返回', () => {
  it('有上一页时返回到上一页（不是首页）', async () => {
    const user = userEvent.setup()
    renderWithHistory(['/expense', '/expense/stats'], '/expense/stats')
    await user.click(screen.getByLabelText('返回'))
    expect(screen.getByTestId('path').textContent).toBe('/expense')
  })

  it('直接打开子页（无历史）时返回首页兜底', async () => {
    const user = userEvent.setup()
    renderWithHistory(['/expense/stats'], '/expense/stats')
    await user.click(screen.getByLabelText('返回'))
    expect(screen.getByTestId('path').textContent).toBe('/')
  })

  it('设置页也显示返回按钮', () => {
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <AppHeader title="设置" />
      </MemoryRouter>,
    )
    expect(screen.getByLabelText('返回')).toBeTruthy()
    expect(screen.queryByLabelText('打开设置')).toBeNull()
  })
})
