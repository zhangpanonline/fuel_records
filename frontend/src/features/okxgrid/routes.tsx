/** okxgrid 领域路由 — 自治。 */
import type { RouteObject } from 'react-router-dom'
import OkxGridHome from './pages/OkxGridHome'

export const okxGridRoutes: RouteObject[] = [
  { path: '/okx-grid', element: <OkxGridHome /> },
]
