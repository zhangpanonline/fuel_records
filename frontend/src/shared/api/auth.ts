/** 认证/账号接口 — 供登录页与设置页共用 */
import { getBaseUrl, getDbEnv, getToken, setToken, clearToken, createApiClient } from './client'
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

export async function login(username: string, password: string): Promise<void> {
  const { data } = await authClient().post<TokenResponse>('/auth/login', { username, password })
  setToken(data.access_token)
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
