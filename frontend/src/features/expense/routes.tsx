/** expense 领域路由 — 自治。 */
import { Suspense } from 'react'
import type { RouteObject } from 'react-router-dom'
import ExpenseLayout from './ExpenseLayout'
import ExpenseHome from './pages/ExpenseHome'
import ExpenseCategories from './pages/ExpenseCategories'
import { ExpenseStats } from './lazyPages'

const fallback = <p style={{ padding: 24, color: 'var(--text-muted)' }}>加载中…</p>

export const expenseRoutes: RouteObject[] = [
  {
    path: '/expense',
    element: <ExpenseLayout />,
    children: [
      { index: true, element: <ExpenseHome /> },
      { path: 'stats', element: <Suspense fallback={fallback}><ExpenseStats /></Suspense> },
      { path: 'categories', element: <ExpenseCategories /> },
    ],
  },
]
