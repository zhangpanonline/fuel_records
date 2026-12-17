/**
 * 共享 API client — token / 数据库环境 / 后端地址 / 无感续期。
 * 三个领域共用同一份传输层，但领域特有接口各自定义在自己的 api.ts。
 */

import axios, {
  type AxiosAdapter,
  type AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
} from 'axios'
// 官方概念：axios 是第三方 HTTP 客户端库，支持浏览器/Node 发请求、拦截器、自动 JSON 序列化
// 当前实现：AxiosInstance 是"可发请求的实例"类型；AxiosRequestConfig 是请求配置类型（baseURL/headers 等），领域要用它传配置；
//           AxiosError 用于把 unknown 异常收窄成带 response/status 的 HTTP 错误；AxiosAdapter 供测试替换 refresh 请求传输层。

// 后端只部署在 fly.io；地址可由 VITE_API_BASE_URL 覆盖（换地址无需改代码）
const DEFAULT_BASE_URL = 'https://fuel-records.fly.dev'
const DB_ENV_KEY = 'fuel_db_env'
const TOKEN_KEY = 'fuel_token'
const REFRESH_TOKEN_KEY = 'fuel_refresh_token'

/** 会话失效事件名：传输层不认识 React 路由，只发事件，由 app 层决定怎么跳登录页。 */
export const SESSION_EXPIRED_EVENT = 'fuel:session-expired'
/** 同一次页面会话里多个请求同时 401 只通知一次，避免重复跳转。 */
let sessionExpiryNotified = false

/** 续期 single-flight：并发 401 共用同一个刷新 Promise，只打一次 /auth/refresh。 */
let refreshPromise: Promise<boolean> | null = null
/** 仅供测试：替换 refresh 请求的 adapter，避免真实网络请求。 */
let refreshAdapterOverride: AxiosAdapter | undefined
export function setRefreshAdapterForTest(adapter?: AxiosAdapter): void {
  refreshAdapterOverride = adapter
}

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

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_TOKEN_KEY)
}

/** 同时落 access + refresh token 并重置一次性闸门（真实登录/续期走这里）。 */
export function setTokens(accessToken: string, refreshToken: string): void {
  localStorage.setItem(TOKEN_KEY, accessToken)
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken)
  sessionExpiryNotified = false
}

/** 兼容旧调用方：只写 access token（store 同步、测试用）。 */
export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
  // 重新登录后允许未来再次发生 401 时重新通知（重置一次性闸门）。
  sessionExpiryNotified = false
}

/** 清除本地凭证；notify=true 时额外发会话失效事件（401 场景），让 UI 引导重新登录。 */
export function clearToken(notify = false): void {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
  if (notify && !sessionExpiryNotified) {
    sessionExpiryNotified = true
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
  }
}

export function isLoggedIn(): boolean {
  return Boolean(getToken())
}

/** 解析 JWT payload 的 exp（秒）；非 JWT 或解析失败返回 null，交给 401 兜底。 */
function readTokenExp(token: string): number | null {
  try {
    const payload = token.split('.')[1]
    if (!payload) return null
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
    const decoded = JSON.parse(atob(padded)) as { exp?: unknown }
    return typeof decoded.exp === 'number' ? decoded.exp : null
  } catch {
    return null
  }
}

/** access token 是否已过期（提前 30 秒判定）；无 token 视为已过期。 */
export function isAccessTokenExpired(token: string | null = getToken()): boolean {
  if (!token) return true
  const exp = readTokenExp(token)
  if (exp === null) return false
  return exp * 1000 <= Date.now() + 30_000
}

/**
 * 无感续期：用 refresh token 换新 token 对。
 * 返回是否成功；并发调用共用同一个 Promise（single-flight）。
 * 用裸 axios（不挂本文件的拦截器），避免 refresh 请求 401 时递归触发续期。
 */
async function refreshTokens(): Promise<boolean> {
  const refreshToken = getRefreshToken()
  if (!refreshToken) return false
  // 官方概念：single-flight——第一个调用创建 Promise，后续并发调用直接复用，避免惊群重复刷新。
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const client = axios.create({ baseURL: `${getBaseUrl()}/api/v1`, timeout: 10_000 })
      if (refreshAdapterOverride) client.defaults.adapter = refreshAdapterOverride
      try {
        const { data } = await client.post(
          '/auth/refresh',
          { refresh_token: refreshToken },
          { headers: { 'X-Database': getDbEnv() } },
        )
        // 成功响应是 {code,data,message} 信封，这里手动拆出 data（裸 axios 没有拆包拦截器）
        const body = data as { data?: { access_token: string; refresh_token: string } }
        const tokens = body && typeof body === 'object' && body.data ? body.data : (body as never)
        if (!tokens?.access_token || !tokens?.refresh_token) return false
        setTokens(tokens.access_token, tokens.refresh_token)
        return true
      } catch {
        return false
      }
    })().finally(() => {
      refreshPromise = null
    })
  }
  return refreshPromise
}

/** 启动/进入受保护路由时调用：access token 过期则主动续期，失败则清凭证并广播失效。 */
export async function refreshSessionIfNeeded(): Promise<boolean> {
  if (!getToken()) return false
  if (!isAccessTokenExpired()) return true
  const ok = await refreshTokens()
  if (!ok) clearToken(true)
  return ok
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
    // 官方概念：onRejected 处理所有失败响应；这里识别 401 并尝试无感续期。
    // 当前实现：JWT access token 24h 过期后，用长效 refresh token 换新 token 并重放原请求；
    //           刷新失败（无 refresh token / refresh 失效）才清凭证 + 发事件 → app 层跳登录页。
    async (error: AxiosError) => {
      const original = error.config as (AxiosRequestConfig & { _retry?: boolean }) | undefined
      const is401 = error.response?.status === 401
      const isRefreshCall = Boolean(original?.url?.includes('/auth/refresh'))
      if (is401 && original && !original._retry && !isRefreshCall) {
        original._retry = true
        const ok = await refreshTokens()
        if (ok) {
          // 用新 access token 覆盖原请求的 Authorization 头并重放（一次）
          if (original.headers) {
            const headers = original.headers as {
              set?: (name: string, value: string) => void
            } & Record<string, unknown>
            if (typeof headers.set === 'function') {
              headers.set('Authorization', `Bearer ${getToken()}`)
            } else {
              headers['Authorization'] = `Bearer ${getToken()}`
            }
          }
          return instance.request(original)
        }
      }
      if (is401) {
        clearToken(true)
      }
      return Promise.reject(error)
    },
  )

  return instance
}
