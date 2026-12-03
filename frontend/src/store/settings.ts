/** 偏好设置 — 主题、数据库环境。持久化到 localStorage。后端地址固定 fly.io，无需切换。 */
import { create } from 'zustand'
import { getDbEnv, setDbEnv } from '@/shared/api/client'

type Theme = 'light' | 'dark'

interface SettingsState {
  theme: Theme
  dbEnv: 'prod' | 'test'
  setTheme: (theme: Theme) => void
  setDbEnv: (env: 'prod' | 'test') => void
}

const THEME_KEY = 'fuel_theme'

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
}

const initialTheme = (localStorage.getItem(THEME_KEY) as Theme) || 'light'
applyTheme(initialTheme)

export const useSettingsStore = create<SettingsState>((set) => ({
  theme: initialTheme,
  dbEnv: getDbEnv(),
  setTheme: (theme) => {
    localStorage.setItem(THEME_KEY, theme)
    applyTheme(theme)
    set({ theme })
  },
  setDbEnv: (env) => {
    setDbEnv(env)
    set({ dbEnv: env })
  },
}))
