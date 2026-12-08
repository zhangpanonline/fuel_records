/**
 * 共享 API client — token / 数据库环境 / 后端地址。
 * 三个领域共用同一份传输层，但领域特有接口各自定义在自己的 api.ts。
 */

import axios, { type AxiosError, type AxiosInstance, type AxiosRequestConfig } from 'axios'
// 官方概念：axios 是第三方 HTTP 客户端库，支持浏览器/Node 发请求、拦截器、自动 JSON 序列化
// 当前实现：AxiosInstance 是"可发请求的实例"类型；AxiosRequestConfig 是请求配置类型（baseURL/headers 等），领域要用它传配置；
//           AxiosError 用于把 unknown 异常收窄成带 response/status 的 HTTP 错误。

// 后端只部署在 fly.io；地址可由 VITE_API_BASE_URL 覆盖（换地址无需改代码）
const DEFAULT_BASE_URL = 'https://fuel-records.fly.dev'
const DB_ENV_KEY = 'fuel_db_env'
const TOKEN_KEY = 'fuel_token'

/** 会话失效事件名：传输层不认识 React 路由，只发事件，由 app 层决定怎么跳登录页。 */
export const SESSION_EXPIRED_EVENT = 'fuel:session-expired'
/** 同一次页面会话里多个请求同时 401 只通知一次，避免重复跳转。 */
let sessionExpiryNotified = false

export function getBaseUrl(): string {
  return import.meta.env.VITE_API_BASE_URL || DEFAULT_BASE_URL
}

export function getDbEnv(): 'prod' | 'test' {
  return localStorage.getItem(DB_ENV_KEY) === 'test' ? 'test' : 'prod'
}

export function setDbEnv(env: 'prod' | 'test'): void {
  localStorage.setItem(DB_ENV_KEY, env)
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
  // 重新登录后允许未来再次发生 401 时重新通知（重置一次性闸门）。
  sessionExpiryNotified = false
}

/** 清除本地凭证；notify=true 时额外发会话失效事件（401 场景），让 UI 引导重新登录。 */
export function clearToken(notify = false): void {
  localStorage.removeItem(TOKEN_KEY)
  if (notify && !sessionExpiryNotified) {
    sessionExpiryNotified = true
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
  }
}

export function isLoggedIn(): boolean {
  return Boolean(getToken())
}

/**
 * 官方概念：响应拦截器在响应到达业务代码前运行，其返回值成为最终 response 交给 await；
 * 当前实现：后端批 5 起成功响应是 {code,data,message}，这里拆成裸 data，上层 api.ts 的 18 处解包点无需改。
 */
export function createApiClient(config?: AxiosRequestConfig): AxiosInstance {
  // 官方概念：? 表示可选参数；工厂接受领域传入的配置（baseURL/headers），统一加拦截器后返回
  // 当前实现：每次调用重建实例并把 config 传给 axios.create，保留"切换设置立即生效"的语义
  const instance = axios.create(config)

  instance.interceptors.response.use(
    // 官方概念：onFulfilled 接收 AxiosResponse，返回值继续传给 await 的业务代码
    (response) => {
      // 官方概念：结构检测——同时有 code/data/message 三字段才认为是信封
      // 当前实现：错误响应 {detail}、204 空 body、非信封数据都不匹配，原样放行
      const body = response.data
      if (
        body !== null &&
        typeof body === 'object' &&
        'code' in body &&
        'data' in body &&
        'message' in body
      ) {
        // 官方概念：赋值修改 response.data，上层 const { data } 拿到的就是拆包后的裸数据
        // 当前实现：只取信封的 data 字段，丢掉 code/message 外壳
        response.data = body.data
      }
      return response
    },
    // 官方概念：onRejected 处理所有失败响应；这里识别 401（会话过期/未授权）并主动清理凭证。
    // 当前实现：JWT 有效期 24h 且无续期，过期后每个数据请求都 401；原代码没有 401 处理，
    //           列表页用 data ?? [] 静默显示空白——用户看到的"加载不出数据"由此而来。
    //           现在统一在传输层：清 token + 发事件 → app 层跳登录页，让用户能重新登录。
    (error: AxiosError) => {
      if (error.response?.status === 401) {
        clearToken(true)
      }
      return Promise.reject(error)
    },
  )

  return instance
}
