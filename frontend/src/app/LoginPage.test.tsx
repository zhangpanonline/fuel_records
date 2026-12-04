/**
 * 登录页测试 — 验证骨架假登录已被真实接口替换。
 *
 * 官方概念：Vitest 是 Vite 生态的测试框架，API 兼容 Jest；describe/it/expect 是全局测试函数。
 * 当前实现：mock 掉 @/shared/api/auth 的 login，避免测试真的发网络请求；断言提交时调用了接口、
 *           成功会跳转、失败会显示后端返回的错误文案。
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
// 官方概念：vi 是 Vitest 的 mock 工具对象，vi.fn() 创建可追踪调用的函数，vi.mock() 替换整个模块。
// 当前实现：用 vi.mock 让登录接口变成可控的假函数，便于断言"是否调用/传了什么参数"。

import { render, screen, fireEvent, waitFor } from '@testing-library/react'
// 官方概念：Testing Library 以用户视角测 UI——render 挂载组件，screen 按可访问文本查元素，
//           fireEvent 模拟用户操作，waitFor 等待异步状态更新完成。
// 当前实现：模拟"输入用户名密码→点进入"，再等待成功跳转或错误提示出现。

import { MemoryRouter } from 'react-router-dom'
// 官方概念：MemoryRouter 是内存版路由，不依赖浏览器地址栏，适合在 jsdom 里测组件。
// 当前实现：LoginPage 用了 useNavigate，必须包在 Router 里才能渲染。

import LoginPage from './LoginPage'
// 当前实现：被测组件。

// 官方概念：vi.mock 在模块加载前替换目标模块，工厂函数返回 mock 后的导出。
// 当前实现：只 mock login，其余导出保持类型占位，避免影响其他引用。
const loginMock = vi.fn()
vi.mock('@/shared/api/auth', () => ({
  login: (...args: unknown[]) => loginMock(...args),
}))

// 官方概念：vi.fn() 创建的 spy 记录每次调用的参数和次数。
// 当前实现：navigateMock 断言登录成功后确实调用了导航。
const navigateMock = vi.fn()
vi.mock('react-router-dom', async (importOriginal) => {
  // 官方概念：importOriginal 保留原模块其余导出（MemoryRouter 等），只覆盖 useNavigate。
  // 当前实现：部分 mock，避免把 MemoryRouter 也替换掉导致测试无法挂载。
  const original = await importOriginal<typeof import('react-router-dom')>()
  return {
    ...original,
    useNavigate: () => navigateMock,
  }
})

function renderPage() {
  // 官方概念：辅助函数封装重复的渲染逻辑，测试代码保持简洁。
  // 当前实现：每个测试都从干净挂载开始。
  return render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
}

describe('LoginPage 真实登录', () => {
  // 官方概念：describe 把相关测试分组，便于阅读和筛选执行。
  beforeEach(() => {
    // 官方概念：beforeEach 在每个 it 前执行，用于重置共享状态，保证测试互不污染。
    loginMock.mockReset()
    // 官方概念：mockReset 清空调用记录和预设返回值。
    navigateMock.mockReset()
    localStorage.clear()
    // 官方概念：清掉 localStorage，避免上一个测试写入的 token 影响认证 store 初始状态。
  })

  it('提交时用输入的账号密码调用真实登录接口', async () => {
    // 官方概念：it 定义一个测试用例；async 因为要等异步提交流程。
    loginMock.mockResolvedValue('jwt-token-from-backend')
    // 官方概念：mockResolvedValue 让 mock 函数返回已 resolve 的 Promise，模拟接口成功。
    // 当前实现：现在 login() 返回真 JWT，mock 也必须返回字符串，供上层同步 store。
    renderPage()

    fireEvent.change(screen.getByPlaceholderText('用户名'), { target: { value: '  zp  ' } })
    // 官方概念：fireEvent.change 模拟用户输入；target.value 是新的输入框值。
    // 当前实现：故意带首尾空格，验证提交前 trim()。
    fireEvent.change(screen.getByPlaceholderText('密码'), { target: { value: 'secret123' } })
    fireEvent.click(screen.getByRole('button', { name: '进入' }))
    // 官方概念：getByRole 按无障碍角色+可访问名称查按钮，比 class 选择器更贴近用户视角。

    await waitFor(() => {
      // 官方概念：waitFor 轮询断言直到通过或超时，适合等异步 state 更新。
      expect(loginMock).toHaveBeenCalledWith('zp', 'secret123')
      // 官方概念：toHaveBeenCalledWith 断言 mock 被调用且参数匹配——这里证明用了真实接口且做了 trim。
    })
    expect(navigateMock).toHaveBeenCalledWith('/', { replace: true })
    // 当前实现：登录成功后跳转到首页且不保留历史记录。
    // 官方概念：localStorage.getItem 读回写入的值，用于验证副作用（side effect）结果。
    // 当前实现：回归测试——token 必须是后端返回的真 JWT，绝不能被用户名 "zp" 覆盖；
    //           之前传用户名给 store.login 会把 fuel_token 写成 "zp"，导致后续请求 401、看不到数据。
    expect(localStorage.getItem('fuel_token')).toBe('jwt-token-from-backend')
    expect(localStorage.getItem('fuel_token')).not.toBe('zp')
  })

  it('登录接口抛错时显示后端返回的中文提示，且不跳转', async () => {
    // 官方概念：这是"失败路径"测试，覆盖异常分支。
    loginMock.mockRejectedValue({ response: { data: { detail: '用户名或密码错误' } } })
    // 官方概念：mockRejectedValue 让 mock 返回 rejected Promise，模拟后端 401。
    // 当前实现：构造 axios 风格错误对象，让 isAxiosError 守卫能识别并取出 detail。
    renderPage()

    fireEvent.change(screen.getByPlaceholderText('用户名'), { target: { value: 'zp' } })
    fireEvent.change(screen.getByPlaceholderText('密码'), { target: { value: 'wrong' } })
    fireEvent.click(screen.getByRole('button', { name: '进入' }))

    expect(await screen.findByText('用户名或密码错误')).toBeInTheDocument()
    // 官方概念：findByText 是异步查询，等元素出现；toBeInTheDocument 来自 jest-dom 匹配器。
    expect(navigateMock).not.toHaveBeenCalled()
    // 当前实现：失败时停留在登录页，不跳转。
  })
})
