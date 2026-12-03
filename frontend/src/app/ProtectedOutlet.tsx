/** 受保护路由壳 — 未登录一律回登录页。单独成文件以满足 fast-refresh 约束。 */
import { Navigate, Outlet } from 'react-router-dom'
import { isLoggedIn } from '@/shared/api/client'

export default function ProtectedOutlet() {
  return isLoggedIn() ? <Outlet /> : <Navigate to="/login" replace />
}
