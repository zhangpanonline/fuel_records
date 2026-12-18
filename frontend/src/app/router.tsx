/** 根路由表 — 只做装配：首页 + 三领域路由展开 + 设置页 + 登录 + 重定向。
 *  关键：这里不知道每个领域内部有哪些页面，领域内增删页面本文件无需改动。 */
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom'
import HomePage from '@/features/home/HomePage'
import SettingsPage from '@/features/settings/SettingsPage'
import LoginPage from './LoginPage'
import ProtectedOutlet from './ProtectedOutlet'
import { fuelRoutes } from '@fuel/routes'
import { expenseRoutes } from '@expense/routes'
import { okxGridRoutes } from '@okxgrid/routes'

const appRoutes: RouteObject[] = [
  { path: '/', element: <HomePage /> },
  { path: '/settings', element: <SettingsPage /> },
  ...fuelRoutes,
  ...expenseRoutes,
  ...okxGridRoutes,
]

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { element: <ProtectedOutlet />, children: appRoutes },
  { path: '*', element: <Navigate to="/" replace /> },
])
