/** 设置页 — 仅保留检查更新与退出登录。 */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AppHeader from '@/shared/ui/AppHeader'
import { useUpdate } from '@/app/updateContext'
import { CURRENT_VERSION } from '@/shared/api/upgrade'
import { useAuthStore } from '@/store/auth'
import styles from './SettingsPage.module.css'

interface Feedback {
  text: string
  error?: boolean
}

export default function SettingsPage() {
  const navigate = useNavigate()
  const logout = useAuthStore((s) => s.logout)
  const { triggerCheck } = useUpdate()
  const [checking, setChecking] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)

  async function handleCheckUpdate() {
    setChecking(true)
    setFeedback(null)
    try {
      const result = await triggerCheck()
      if (result.status === 'latest') {
        setFeedback({ text: '已是最新版本' })
      } else if (result.status === 'error') {
        setFeedback({ text: `检查失败：${result.message}`, error: true })
      }
    } finally {
      setChecking(false)
    }
  }

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="page">
      <AppHeader title="设置" />
      <main className={styles.body}>
        <section className={styles.hero}>
          <div className={styles.mark} aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
          <div className={styles.heroText}>
            <h1 className={styles.appName}>九格</h1>
            <p className={styles.version}>当前版本 v{CURRENT_VERSION}</p>
          </div>
        </section>

        <section className={styles.card}>
          <div className={styles.item}>
            <div className={styles.itemText}>
              <span className={styles.itemTitle}>检查更新</span>
              <span className={styles.itemDesc}>获取最新版本并直接下载安装</span>
            </div>
            <button
              type="button"
              className={styles.checkButton}
              onClick={handleCheckUpdate}
              disabled={checking}
            >
              {checking ? '检查中…' : '检查更新'}
            </button>
          </div>
          {feedback ? (
            <p
              className={`${styles.feedback} ${feedback.error ? styles.feedbackError : ''}`}
              role="status"
            >
              {feedback.text}
            </p>
          ) : null}
        </section>

        <section className={styles.card}>
          <button type="button" className={styles.logout} onClick={handleLogout}>
            退出登录
          </button>
        </section>
      </main>
    </div>
  )
}
