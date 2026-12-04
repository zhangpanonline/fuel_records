/**
 * 更新服务测试 — 版本号折算 + 三种检查结果（有新版本 / 已是最新 / 查询失败）。
 *
 * 官方概念：vi.mock 在模块加载前替换依赖；vi.hoisted 让变量在 mock 工厂与测试间共享（提升后仍可用）
 * 当前实现：把共享 client 的 createApiClient 换成一个 get() 受控的假实例，避免真实网络请求
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
// 官方概念：vitest 提供测试框架 API；vi 是 mock 工具，beforeEach 在每个用例前执行
// 当前实现：用 vi.fn 造可控的 get 方法，用 beforeEach 重置

// 官方概念：vi.hoisted 里的代码会被提升到 import 之前执行，返回的对象可在 vi.mock 工厂里引用
// 当前实现：mockGet 是假的 HTTP get 方法，测试用例通过 mockResolvedValueOnce 控制返回
const { mockGet } = vi.hoisted(() => ({
  mockGet: vi.fn(),
}))

// 官方概念：vi.mock 第一个参数是模块路径，第二个是工厂函数；importOriginal 保留未替换的导出
// 当前实现：只替换 createApiClient，getBaseUrl 等真实导出保持不变
vi.mock('./client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./client')>()
  return {
    ...actual,
    createApiClient: () => ({ get: mockGet }),
  }
})

import { versionToCode, checkUpdate, CURRENT_VERSION } from './upgrade'
// 官方概念：被测试模块放在 vi.mock 之后 import，确保 mock 先生效（Vitest 会提升 vi.mock 调用）
// 当前实现：导入纯函数与检查函数进行断言

// 官方概念：模块级常量在 import 之后求值一次；用"当前版本码 +1"构造一个永远更高的远端版本
// 当前实现：避免发版升版本后，测试里写死的 20001 反而不高于本地 CURRENT_VERSION（2.0.1），
//           导致 available 断言退化成 latest——这正是本次 CI 失败的原因
const NEWER_CODE = versionToCode(CURRENT_VERSION) + 1

describe('versionToCode 版本号折算', () => {
  // 官方概念：表驱动测试用 it.each 把多组输入压缩成一个用例，参数按顺序填充占位符
  // 当前实现：覆盖 v1 约定的 MAJOR×10000 + MINOR×100 + PATCH 公式
  it.each([
    ['2.0.0', 20000],
    ['1.1.8', 10108],
    ['0.0.16', 16],
    ['0.10.0', 1000],
  ])('%s → %i', (version, expected) => {
    // 官方概念：expect().toBe 断言严格相等
    // 当前实现：验证折算结果
    expect(versionToCode(version)).toBe(expected)
  })
})

describe('checkUpdate 版本检查', () => {
  // 官方概念：beforeEach 在每个测试前运行，保证用例互不干扰
  // 当前实现：清空上一条用例设置的 mock 返回值
  beforeEach(() => {
    mockGet.mockReset()
  })

  // 官方概念：async 测试函数返回 Promise，vitest 会等待完成
  // 当前实现：mock 后端返回更高版本，断言 available 且 apk_url 补全绝对地址
  it('远端版本更高时返回 available 并补全 apk_url', async () => {
    // 官方概念：mockResolvedValue 让假函数返回指定 Promise 结果
    // 当前实现：模拟信封已被 client 拆包后的裸数据（createApiClient 已被替换）
    mockGet.mockResolvedValue({
      data: {
        version_code: NEWER_CODE,
        version_name: '9.9.9',
        apk_url: '/api/v1/app/apk',
        release_notes: '修复更新检查',
      },
    })

    // 官方概念：await 等待检查结果
    // 当前实现：调用真实 checkUpdate
    const result = await checkUpdate()

    // 官方概念：expect().toEqual 深度比较对象
    // 当前实现：断言返回 available 及完整字段
    expect(result).toEqual({
      status: 'available',
      info: {
        version_code: NEWER_CODE,
        version_name: '9.9.9',
        apk_url: 'https://fuel-records.fly.dev/api/v1/app/apk',
        release_notes: '修复更新检查',
      },
    })
    // 官方概念：toHaveBeenCalledWith 断言调用参数
    // 当前实现：确认请求路径是版本接口
    expect(mockGet).toHaveBeenCalledWith('/api/v1/app/version', expect.any(Object))
  })

  // 官方概念：绝对路径测试——mock 返回已是 http 开头的 apk_url
  // 当前实现：断言不会被重复拼接 base
  it('apk_url 已是绝对地址时原样返回', async () => {
    mockGet.mockResolvedValue({
      data: {
        version_code: NEWER_CODE,
        version_name: '9.9.9',
        apk_url: 'https://cdn.example.com/app.apk',
      },
    })
    const result = await checkUpdate()
    // 官方概念：类型收窄后访问 info（status 为 available 时才有该字段）
    // 当前实现：断言绝对地址保持不变
    if (result.status === 'available') {
      expect(result.info.apk_url).toBe('https://cdn.example.com/app.apk')
      expect(result.info.release_notes).toBeNull()
    } else {
      throw new Error('预期返回 available')
    }
  })

  // 官方概念：相等版本不触发更新
  // 当前实现：mock 返回与本地相同版本码（20000），断言 latest
  it('远端版本不高于本地时返回 latest', async () => {
    mockGet.mockResolvedValue({
      data: {
        version_code: versionToCode(CURRENT_VERSION),
        version_name: CURRENT_VERSION,
        apk_url: '/api/v1/app/apk',
      },
    })
    const result = await checkUpdate()
    // 官方概念：toEqual 比较对象
    // 当前实现：断言 latest
    expect(result).toEqual({ status: 'latest' })
  })

  // 官方概念：mockRejectedValue 让假函数抛错，模拟网络失败
  // 当前实现：断言 error 带原因，而不是误报"已是最新"
  it('查询失败时返回 error 并带原因', async () => {
    mockGet.mockRejectedValue(new Error('Network Error'))
    const result = await checkUpdate()
    expect(result).toEqual({ status: 'error', message: 'Network Error' })
  })
})
