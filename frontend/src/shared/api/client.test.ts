import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { AxiosAdapter } from 'axios'
import {
  createApiClient,
  SESSION_EXPIRED_EVENT,
  getToken,
  getRefreshToken,
  setTokens,
  clearToken,
  setRefreshAdapterForTest,
} from './client'

// 官方概念：adapter 是 axios 的传输层钩子，替换它可模拟响应而不发真实网络请求
// 当前实现：工厂函数造一个返回指定数据的 adapter，注入到 createApiClient 产出的实例
function mockAdapter(data: unknown, status: number): AxiosAdapter {
  // 官方概念：AxiosAdapter 接收 config、返回 Promise<AxiosResponse>；类型要求 statusText/headers/config 齐全
  // 当前实现：只填测试需要的 data/status，其余给最小合法值
  return (async (config) => ({
    data,
    status,
    statusText: 'mock',
    headers: {},
    config,
  })) as AxiosAdapter
}

describe('createApiClient 响应拦截器', () => {
  it('信封响应被拆成裸 data', async () => {
    // 官方概念：拦截器在响应交给业务代码前运行，其返回值成为 await 拿到的 response
    // 当前实现：模拟后端信封，断言上层拿到的 response.data 是拆包后的裸数据
    const client = createApiClient()
    client.defaults.adapter = mockAdapter(
      { code: '0', data: { pong: true }, message: 'success' },
      200,
    )

    const { data } = await client.get('/api/v1/ping')
    expect(data).toEqual({ pong: true })
  })

  it('错误 detail 响应原样放行', async () => {
    // 官方概念：结构检测不匹配信封三字段时拦截器返回原 response
    // 当前实现：模拟裸 {detail}，断言没被误拆
    const client = createApiClient()
    client.defaults.adapter = mockAdapter({ detail: '分类不存在' }, 404)

    const { data } = await client.get('/api/v1/fail')
    expect(data).toEqual({ detail: '分类不存在' })
  })
})

/** 造一个 401 失败响应（axios adapter 拒绝），模拟 JWT 过期。 */
function rejectAdapter(status: number): AxiosAdapter {
  return (async (config) => {
    throw { response: { status, data: { detail: '会话已过期' } }, config }
  }) as AxiosAdapter
}

describe('会话过期（401）处理', () => {
  beforeEach(() => {
    // 每个用例从"已登录"开始；setTokens 同时重置一次性通知闸门。
    // 不设 refresh adapter：refresh 请求因无 adapter 走真实网络会失败 → 触发清 token 路径。
    setTokens('valid-jwt', '')
    setRefreshAdapterForTest(undefined)
  })
  afterEach(() => {
    localStorage.clear()
    setRefreshAdapterForTest(undefined)
  })

  it('无 refresh token 时 401 清掉本地 token 并派发会话失效事件', async () => {
    const onExpired = vi.fn()
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)

    const client = createApiClient()
    client.defaults.adapter = rejectAdapter(401)
    await expect(client.get('/api/v1/ping')).rejects.toMatchObject({ response: { status: 401 } })

    expect(getToken()).toBeNull()
    expect(onExpired).toHaveBeenCalledTimes(1)
    window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  })

  it('非 401 错误不清 token、不派发事件', async () => {
    const onExpired = vi.fn()
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)

    const client = createApiClient()
    client.defaults.adapter = rejectAdapter(500)
    await expect(client.get('/api/v1/ping')).rejects.toMatchObject({ response: { status: 500 } })

    expect(getToken()).toBe('valid-jwt')
    expect(onExpired).not.toHaveBeenCalled()
    window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  })

  it('无 refresh 时并发多个 401 只派发一次会话失效事件', async () => {
    const onExpired = vi.fn()
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)

    const client = createApiClient()
    client.defaults.adapter = rejectAdapter(401)
    await Promise.all([
      client.get('/a').catch(() => undefined),
      client.get('/b').catch(() => undefined),
      client.get('/c').catch(() => undefined),
    ])

    expect(onExpired).toHaveBeenCalledTimes(1)
    clearToken()
    window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  })

  it('重新登录后闸门重置，再次 401 仍能通知', async () => {
    const onExpired = vi.fn()
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)

    const client = createApiClient()
    client.defaults.adapter = rejectAdapter(401)
    await client.get('/a').catch(() => undefined)
    expect(onExpired).toHaveBeenCalledTimes(1)

    setTokens('renewed-jwt', '') // 模拟用户重新登录
    await client.get('/b').catch(() => undefined)
    expect(onExpired).toHaveBeenCalledTimes(2)
    window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  })
})

describe('401 无感续期', () => {
  beforeEach(() => {
    setTokens('expired-jwt', 'valid-refresh')
  })
  afterEach(() => {
    localStorage.clear()
    setRefreshAdapterForTest(undefined)
  })

  it('401 后用 refresh token 换新 token 并重放请求，用户无感', async () => {
    // 第一次请求 401，续期返回新 token 对，重放后成功
    let calls = 0
    const adapter: AxiosAdapter = (async (config) => {
      calls += 1
      const url = String(config.url || '')
      if (url.includes('/auth/refresh')) {
        return {
          data: {
            code: '0',
            message: 'success',
            data: { access_token: 'new-jwt', refresh_token: 'new-refresh', token_type: 'bearer' },
          },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        } as never
      }
      if (calls === 1) {
        throw { response: { status: 401, data: { detail: '过期' } }, config }
      }
      return {
        data: { code: '0', message: 'success', data: { ok: true } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      } as never
    }) as AxiosAdapter

    const client = createApiClient()
    client.defaults.adapter = adapter
    setRefreshAdapterForTest(adapter)

    const onExpired = vi.fn()
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    const { data } = await client.get('/api/v1/ping')

    expect(data).toEqual({ ok: true })
    expect(getToken()).toBe('new-jwt')
    expect(getRefreshToken()).toBe('new-refresh')
    expect(onExpired).not.toHaveBeenCalled()
    expect(calls).toBe(3) // 原请求(401) + refresh + 重放
    window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  })

  it('并发 401 只刷新一次（single-flight），且重放都成功', async () => {
    let refreshCalls = 0
    const refreshAdapter: AxiosAdapter = (async (config) => {
      refreshCalls += 1
      return {
        data: {
          code: '0',
          message: 'success',
          data: { access_token: 'new-jwt', refresh_token: 'new-refresh' },
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      } as never
    }) as AxiosAdapter
    setRefreshAdapterForTest(refreshAdapter)

    // 业务请求 adapter：第一次 401，重放（_retry=true，带新 token）后成功
    const bizAdapter: AxiosAdapter = (async (config) => {
      if (!(config as { _retry?: boolean })._retry) {
        throw { response: { status: 401, data: { detail: '过期' } }, config }
      }
      return {
        data: { code: '0', message: 'success', data: { ok: true } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      } as never
    }) as AxiosAdapter

    const client = createApiClient()
    client.defaults.adapter = bizAdapter
    const results = await Promise.all([
      client.get('/a'),
      client.get('/b'),
      client.get('/c'),
    ])

    expect(results.map((r) => r.data)).toEqual([{ ok: true }, { ok: true }, { ok: true }])
    expect(refreshCalls).toBe(1)
    expect(getToken()).toBe('new-jwt')
  })

  it('refresh 失败（失效 refresh token）则清凭证并跳登录', async () => {
    const refreshAdapter: AxiosAdapter = (async (config) => {
      throw { response: { status: 401, data: { detail: 'refresh 失效' } }, config }
    }) as AxiosAdapter
    setRefreshAdapterForTest(refreshAdapter)

    const client = createApiClient()
    client.defaults.adapter = rejectAdapter(401)
    const onExpired = vi.fn()
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)

    await expect(client.get('/a')).rejects.toMatchObject({ response: { status: 401 } })
    expect(getToken()).toBeNull()
    expect(getRefreshToken()).toBeNull()
    expect(onExpired).toHaveBeenCalledTimes(1)
    window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  })
})
