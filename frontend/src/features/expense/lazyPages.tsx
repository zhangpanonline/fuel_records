/** 懒加载的 expense 页面 — 只导出组件，满足 fast-refresh 规则。 */
import { lazy } from 'react'

// 统计页含 recharts，独立 chunk
export const ExpenseStats = lazy(() => import('./pages/ExpenseStats'))
