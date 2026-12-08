/** 受保护路由壳 — 未登录或会话过期一律回登录页。单独成文件以满足 fast-refresh 约束。 */
import { useEffect } from 'react'
// 官方概念：useEffect 在组件挂载后订阅外部事件（这里监听传输层的会话失效事件）。
// 当前实现：401 时共享 client 清掉 token 并派发事件，本组件收到后跳登录页。
import { Navigate, Outlet, useNavigate } from 'react-router-dom'
import { isLoggedIn, SESSION_EXPIRED_EVENT } from '@/shared/api/client'

export default function ProtectedOutlet() {
  const navigate = useNavigate()

  useEffect(() => {
    // 官方概念：addEventListener 订阅事件，返回的函数作为 cleanup，组件卸载时自动取消订阅。
    // 当前实现：JWT 过期（401）时 client.ts 派发本事件，这里用 replace 跳登录页，
    //           replace 让用户按返回键不会回到已失效的页面。
    const onExpired = () => navigate('/login', { replace: true })
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [navigate])

  return isLoggedIn() ? <Outlet /> : <Navigate to="/login" replace />
}
