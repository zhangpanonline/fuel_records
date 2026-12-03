/** docs 领域路由 — 自治。 */
import type { RouteObject } from 'react-router-dom'
import DocsLayout from './DocsLayout'
import DocsHome from './pages/DocsHome'

export const docsRoutes: RouteObject[] = [
  {
    path: '/docs',
    element: <DocsLayout />,
    children: [{ index: true, element: <DocsHome /> }],
  },
]
