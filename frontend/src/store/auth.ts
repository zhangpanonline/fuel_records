/** 会话状态 — token 之外的少量客户端态。数据本身交给 TanStack Query，不放这里。 */
import { create } from 'zustand'
import { getToken, setToken, clearToken } from '@/shared/api/client'

interface AuthState {
  token: string | null
  login: (token: string) => void
  logout: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  token: getToken(),
  login: (token) => {
    setToken(token)
    set({ token })
  },
  logout: () => {
    clearToken()
    set({ token: null })
  },
}))
