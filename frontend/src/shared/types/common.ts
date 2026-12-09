/** 共享领域类型 — 跨领域使用的公共类型放这里，领域专属类型放各自 types.ts */

export interface UserInfo {
  id: number
  username: string
  created_at?: string
}

export interface TokenResponse {
  access_token: string
  token_type: string
  refresh_token: string
}
