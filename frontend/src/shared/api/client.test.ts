import { describe, it, expect } from 'vitest'
import type { AxiosAdapter } from 'axios'
import { createApiClient } from './client'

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
