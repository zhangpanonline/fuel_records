/** 设置页 — 一等公民页面，顶栏齿轮进入。设置项：主题 / 数据库环境 / 检查更新 / 退出登录。 */
import { useState } from 'react'
import AppHeader from '@/shared/ui/AppHeader'
import { useSettingsStore } from '@/store/settings'
import { useAuthStore } from '@/store/auth'
import { useNavigate } from 'react-router-dom'
import styles from './SettingsPage.module.css'

export default function SettingsPage() {
  const navigate = useNavigate()
  const { theme, dbEnv, setTheme, setDbEnv } = useSettingsStore()
  const logout = useAuthStore((s) => s.logout)
  const [checking, setChecking] = useState(false)

  function handleCheckUpdate() {
    setChecking(true)
    // 骨架阶段：后续接真实更新检查接口
    window.setTimeout(() => setChecking(false), 600)
  }

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="page">
      <AppHeader title="设置" />
      <main className={styles.body}>
        <section className={styles.group}>
          <h2 className={styles.groupTitle}>外观</h2>
          <div className={styles.row}>
            <span>主题</span>
            <div className={styles.segment}>
              <button
                className={theme === 'light' ? styles.selected : ''}
                onClick={() => setTheme('light')}
              >
                浅色
              </button>
              <button
                className={theme === 'dark' ? styles.selected : ''}
                onClick={() => setTheme('dark')}
              >
                深色
              </button>
            </div>
          </div>
        </section>

        <section className={styles.group}>
          <h2 className={styles.groupTitle}>服务</h2>
          <div className={styles.row}>
            <span>数据库</span>
            <div className={styles.segment}>
              <button
                className={dbEnv === 'prod' ? styles.selected : ''}
                onClick={() => setDbEnv('prod')}
              >
                正式库
              </button>
              <button
                className={dbEnv === 'test' ? styles.selected : ''}
                onClick={() => setDbEnv('test')}
              >
                测试库
              </button>
            </div>
          </div>
          <div className={styles.row}>
            <span>版本</span>
            <button className={styles.action} onClick={handleCheckUpdate} disabled={checking}>
              {checking ? '检查中…' : '检查更新'}
            </button>
          </div>
        </section>

        <section className={styles.group}>
          <button className={styles.logout} onClick={handleLogout}>
            退出登录
          </button>
        </section>
      </main>
    </div>
  )
}
