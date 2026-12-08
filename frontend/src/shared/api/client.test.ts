import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { AxiosAdapter } from 'axios'
import {
  createApiClient,
  SESSION_EXPIRED_EVENT,
  getToken,
  setToken,
  clearToken,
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
    // 每个用例从"已登录"开始；setToken 同时重置一次性通知闸门。
    setToken('valid-jwt')
  })
  afterEach(() => {
    localStorage.clear()
  })

  it('401 清掉本地 token 并派发会话失效事件', async () => {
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

  it('并发多个 401 只派发一次会话失效事件', async () => {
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

    setToken('renewed-jwt') // 模拟用户重新登录
    await client.get('/b').catch(() => undefined)
    expect(onExpired).toHaveBeenCalledTimes(2)
    window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  })
})
