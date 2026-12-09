/** 认证/账号接口 — 供登录页与设置页共用 */
import { getBaseUrl, getDbEnv, getToken, setTokens, clearToken, createApiClient } from './client'
// 官方概念：createApiClient 是批 5 的共享工厂，内部挂了信封拆包拦截器
// 当前实现：删掉 import axios（不再自己 create），改用共享工厂；其余 import 不变
import type { TokenResponse, UserInfo } from '@/shared/types/common'

// 官方概念：每次请求重建实例，动态读最新 token/db/baseURL（切换设置后立即生效）
// 当前实现：改用共享工厂并传入原本的 baseURL/headers；拆包拦截器随工厂自动带上，解包点不动
function authClient() {
  return createApiClient({
    baseURL: `${getBaseUrl()}/api/v1`,
    headers: {
      ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      'X-Database': getDbEnv(),
    },
  })
}

/**
 * 官方概念：async 函数返回 Promise，泛型参数 Promise<string> 表示 resolve 时携带字符串。
 * 当前实现：登录成功后把后端签发的 access_token 落 localStorage，并把它返回给调用方——
 *           上层必须用这个真 token 同步 Zustand store，否则 store 的 setToken 会把它覆盖成用户名。
 */
export async function login(username: string, password: string): Promise<string> {
  // 官方概念：await 暂停执行直到 Promise resolve，const { data } 是对象解构语法取响应体。
  // 当前实现：信封拆包拦截器已把 {code,data,message} 的 data 摊平，这里 data 就是 TokenResponse。
  const { data } = await authClient().post<TokenResponse>('/auth/login', { username, password })
  // 官方概念：localStorage 是浏览器持久化存储，setItem 的键值在页面刷新后仍保留。
  // 当前实现：把真 access JWT 写入 fuel_token、refresh token 写入 fuel_refresh_token，供无感续期用。
  setTokens(data.access_token, data.refresh_token)
  // 官方概念：return 让 async 函数的 Promise resolve 为这个值。
  // 当前实现：返回真 token 供上层同步 store，避免上层误用用户名当 token 覆盖 localStorage。
  return data.access_token
}

export async function register(username: string, password: string): Promise<void> {
  await authClient().post('/auth/register', { username, password })
}

export async function getCurrentUser(): Promise<UserInfo> {
  const { data } = await authClient().get<UserInfo>('/auth/me')
  return data
}

export function logout(): void {
  clearToken()
}
