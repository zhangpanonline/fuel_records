/** Android 系统返回（含手势）：非首页退回上一页/首页，首页才退出 App。 */
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'

export default function BackButtonHandler() {
  const navigate = useNavigate()

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    let cancelled = false
    let remove: (() => Promise<void>) | null = null

    void App.addListener('backButton', ({ canGoBack }) => {
      if (window.location.pathname === '/') {
        void App.exitApp()
        return
      }
      if (canGoBack) {
        navigate(-1)
      } else {
        navigate('/', { replace: true })
      }
    }).then((handle) => {
      if (cancelled) {
        void handle.remove()
      } else {
        remove = () => handle.remove()
      }
    })

    return () => {
      cancelled = true
      if (remove) void remove()
    }
  }, [navigate])

  return null
}
