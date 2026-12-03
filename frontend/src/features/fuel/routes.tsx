/** fuel 领域路由 — 自治，根路由表只管展开，不感知内部页面。 */
import { Suspense } from 'react'
import type { RouteObject } from 'react-router-dom'
import FuelLayout from './FuelLayout'
import FuelHome from './pages/FuelHome'
import { FuelStats } from './lazyPages'

export const fuelRoutes: RouteObject[] = [
  {
    path: '/fuel',
    element: <FuelLayout />,
    children: [
      { index: true, element: <FuelHome /> },
      {
        path: 'stats',
        element: (
          <Suspense fallback={<p style={{ padding: 24, color: 'var(--text-muted)' }}>加载统计…</p>}>
            <FuelStats />
          </Suspense>
        ),
      },
    ],
  },
]
