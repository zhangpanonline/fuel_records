/** 受保护路由壳 — 未登录或会话过期一律回登录页。单独成文件以满足 fast-refresh 约束。 */
import { useEffect, useState } from 'react'
// 官方概念：useEffect 在组件挂载后订阅外部事件（这里监听传输层的会话失效事件）。
// 当前实现：401 时共享 client 清掉 token 并派发事件，本组件收到后跳登录页。
import { Navigate, Outlet, useNavigate } from 'react-router-dom'
import {
  isAccessTokenExpired,
  isLoggedIn,
  refreshSessionIfNeeded,
  SESSION_EXPIRED_EVENT,
} from '@/shared/api/client'
import BackButtonHandler from './BackButtonHandler'

export default function ProtectedOutlet() {
  const navigate = useNavigate()
  // 挂载时若 token 已过期则先走续期，避免首页无请求导致过期状态一直不被发现。
  const [status, setStatus] = useState<'checking' | 'authed' | 'guest'>(() => {
    if (!isLoggedIn()) return 'guest'
    return isAccessTokenExpired() ? 'checking' : 'authed'
  })

  useEffect(() => {
    // 官方概念：addEventListener 订阅事件，返回的函数作为 cleanup，组件卸载时自动取消订阅。
    // 当前实现：JWT 过期（401）时 client.ts 派发本事件，这里用 replace 跳登录页，
    //           replace 让用户按返回键不会回到已失效的页面。
    const onExpired = () => {
      setStatus('guest')
      navigate('/login', { replace: true })
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [navigate])

  useEffect(() => {
    if (status !== 'checking') return
    let cancelled = false
    void refreshSessionIfNeeded().then((ok) => {
      if (cancelled) return
      if (ok) {
        setStatus('authed')
      } else {
        setStatus('guest')
        navigate('/login', { replace: true })
      }
    })
    return () => {
      cancelled = true
    }
  }, [status, navigate])

  if (status === 'checking') return null
  if (status !== 'authed') return <Navigate to="/login" replace />
  return (
    <>
      <BackButtonHandler />
      <Outlet />
    </>
  )
}
