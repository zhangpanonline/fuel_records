/** 懒加载的领域页面 — 单独成文件，让 fast-refresh 规则满意（本文件只导出组件）。 */
import { lazy } from 'react'

// 统计页含 recharts，体积大，独立 chunk，不拖累首屏
export const FuelStats = lazy(() => import('./pages/FuelStats'))
