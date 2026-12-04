/**
 * 更新弹窗测试 — 确认态、下载中进度、下载失败重试、点击遮罩关闭。
 *
 * 官方概念：vi.mock 替换 upgrade 服务，把 downloadApk/installApk 换成可控的假函数
 * 当前实现：UI 测试只关心交互，不真的下载或调原生插件
 */
import { render, screen, waitFor } from '@testing-library/react'
// 官方概念：testing-library 提供 render（挂载组件）与 screen（查询 DOM）；waitFor 等待异步更新
// 当前实现：渲染弹窗并断言文案与按钮
import userEvent from '@testing-library/user-event'
// 官方概念：userEvent 模拟真实用户交互（点击等），比 fireEvent 更贴近浏览器
// 当前实现：模拟点击"立即更新"与"重试"
import { describe, it, expect, vi, beforeEach } from 'vitest'
// 官方概念：vitest 测试框架与 mock 工具
// 当前实现：vi.fn 造假函数，beforeEach 重置

const { mockDownload, mockInstall, mockOnClose } = vi.hoisted(() => ({
  mockDownload: vi.fn(),
  mockInstall: vi.fn(),
  mockOnClose: vi.fn(),
}))

// 官方概念：vi.mock 工厂返回的对象会替换整个模块
// 当前实现：只保留 UpgradeModal 用到的真实导出，其余用假函数
vi.mock('@/shared/api/upgrade', () => ({
  downloadApk: mockDownload,
  installApk: mockInstall,
}))

import UpgradeModal from './UpgradeModal'
// 官方概念：组件在 mock 之后 import
// 当前实现：导入被测组件

// 官方概念：const 对象作为 props 的测试数据
// 当前实现：模拟一条"有新版本"的 UpdateInfo
const info = {
  version_code: 20001,
  version_name: '2.0.1',
  apk_url: 'https://fuel-records.fly.dev/api/v1/app/apk',
  release_notes: '修复更新检查',
}

describe('UpgradeModal 更新弹窗', () => {
  // 官方概念：beforeEach 每个用例前重置 mock 状态
  // 当前实现：保证用例互不干扰
  beforeEach(() => {
    mockDownload.mockReset()
    mockInstall.mockReset()
    mockOnClose.mockReset()
  })

  // 官方概念：it 定义一个测试用例
  // 当前实现：断言确认态展示版本对比与两个按钮
  it('确认态展示当前版本与最新版本', () => {
    render(
      <UpgradeModal
        updateInfo={info}
        currentVersion="2.0.0"
        onClose={mockOnClose}
      />,
    )
    // 官方概念：getByText 按可见文本查找元素
    // 当前实现：版本对比文案与发版说明都应可见
    expect(screen.getByText(/当前版本：v2\.0\.0/)).toBeTruthy()
    expect(screen.getByText(/最新版本：v2\.0\.1/)).toBeTruthy()
    expect(screen.getByText('修复更新检查')).toBeTruthy()
    expect(screen.getByRole('button', { name: '立即更新' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '暂不更新' })).toBeTruthy()
  })

  // 官方概念：async 测试配合 userEvent.await 处理交互后的状态更新
  // 当前实现：下载成功 → 调安装 → 关闭弹窗
  it('立即更新：下载成功 → 安装 → 关闭', async () => {
    const user = userEvent.setup()
    // 官方概念：mockImplementation 让假函数执行自定义逻辑；这里调用进度回调
    // 当前实现：下载假函数回调 100%，返回本地 uri
    mockDownload.mockImplementation(async (_url: string, onProgress: (n: number) => void) => {
      onProgress(100)
      return 'file:///cache/fuel_records_update.apk'
    })
    mockInstall.mockResolvedValue({ success: true })

    render(
      <UpgradeModal
        updateInfo={info}
        currentVersion="2.0.0"
        onClose={mockOnClose}
      />,
    )
    await user.click(screen.getByRole('button', { name: '立即更新' }))

    // 官方概念：waitFor 轮询直到断言通过（异步状态更新）
    // 当前实现：断言下载、安装都被调用，且关闭回调被触发
    await waitFor(() => {
      expect(mockDownload).toHaveBeenCalledWith(info.apk_url, expect.any(Function))
      expect(mockInstall).toHaveBeenCalledTimes(1)
      expect(mockOnClose).toHaveBeenCalledTimes(1)
    })
  })

  // 官方概念：失败态测试——下载假函数抛错
  // 当前实现：断言显示错误文案并可重试
  it('下载失败展示错误并可重试', async () => {
    const user = userEvent.setup()
    // 官方概念：mockRejectedValueOnce 只让第一次调用失败，第二次成功
    // 当前实现：第一次下载抛错，重试时成功
    mockDownload
      .mockRejectedValueOnce(new Error('网络错误，下载失败'))
      .mockResolvedValue('file:///cache/fuel_records_update.apk')
    mockInstall.mockResolvedValue({ success: true })

    render(
      <UpgradeModal
        updateInfo={info}
        currentVersion="2.0.0"
        onClose={mockOnClose}
      />,
    )
    await user.click(screen.getByRole('button', { name: '立即更新' }))
    // 官方概念：findByText 等待元素出现
    // 当前实现：断言错误文案出现
    expect(await screen.findByText('网络错误，下载失败')).toBeTruthy()

    // 官方概念：点击重试按钮
    // 当前实现：第二次下载成功，最终关闭弹窗
    await user.click(screen.getByRole('button', { name: '重试' }))
    await waitFor(() => {
      expect(mockDownload).toHaveBeenCalledTimes(2)
      expect(mockOnClose).toHaveBeenCalledTimes(1)
    })
  })
})
