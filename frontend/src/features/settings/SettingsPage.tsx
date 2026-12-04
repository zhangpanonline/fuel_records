/** 设置页 — 一等公民页面，顶栏齿轮进入。设置项：主题 / 数据库环境 / 检查更新 / 退出登录。 */
import { useState } from 'react'
// 官方概念：useState 是 React 状态 Hook，保存"检查中"与"检查结果文案"这类局部 UI 状态
// 当前实现：checking 控制按钮禁用与文案，message 展示检查反馈
import AppHeader from '@/shared/ui/AppHeader'
import { useSettingsStore } from '@/store/settings'
import { useAuthStore } from '@/store/auth'
import { useNavigate } from 'react-router-dom'
// 官方概念：useNavigate 是 react-router 的导航 Hook，返回可跳转的函数
// 当前实现：退出登录后跳转登录页
import { useUpdate } from '@/app/updateContext'
// 官方概念：自定义 Hook 读取 Context；当前实现：拿到全局 triggerCheck，与自动检查共用一套逻辑
import { CURRENT_VERSION } from '@/shared/api/upgrade'
// 官方概念：构建期注入的版本常量；当前实现：设置页展示"当前版本 v2.0.0"
import styles from './SettingsPage.module.css'
// 官方概念：CSS Modules 局部样式；当前实现：页面样式

export default function SettingsPage() {
  // 官方概念：Hook 只能在组件顶层调用
  // 当前实现：取出导航函数、设置项、登出方法与更新检查方法
  const navigate = useNavigate()
  const { theme, dbEnv, setTheme, setDbEnv } = useSettingsStore()
  const logout = useAuthStore((s) => s.logout)
  const { triggerCheck } = useUpdate()
  // 官方概念：boolean 状态表示开关；string 状态展示文案，空串表示无反馈
  // 当前实现：checking 防止重复点击，message 显示"已是最新"或错误信息
  const [checking, setChecking] = useState(false)
  const [message, setMessage] = useState('')

  /**
   * 官方概念：async 函数返回 Promise，配合 try/finally 保证状态复位
   * 当前实现：调用全局检查；有新版本由 Provider 弹窗，这里只处理"最新"与"失败"的反馈
   */
  async function handleCheckUpdate() {
    // 官方概念：赋值 state 触发重渲染
    // 当前实现：进入检查态并清空旧反馈
    setChecking(true)
    setMessage('')
    try {
      // 官方概念：await 等待异步检查结果（判别联合）
      // 当前实现：复用 Provider 的 triggerCheck，避免两套检查逻辑漂移
      const result = await triggerCheck()
      // 官方概念：switch 按 status 分支处理判别联合
      // 当前实现：available 由弹窗接管不提示；latest 提示已是最新；error 展示原因
      if (result.status === 'latest') {
        setMessage('已是最新版本')
      } else if (result.status === 'error') {
        setMessage(`检查失败：${result.message}`)
      }
    } finally {
      // 官方概念：finally 无论成功失败都执行
      // 当前实现：退出检查态，按钮恢复可点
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
            {/* 官方概念：span 是行内容器；当前实现：标签 + 当前版本号一起展示 */}
            <span>版本 v{CURRENT_VERSION}</span>
            {/* 官方概念：disabled 属性禁用按钮，防止检查中重复点击；当前实现：checking 为 true 时禁用 */}
            <button className={styles.action} onClick={handleCheckUpdate} disabled={checking}>
              {/* 官方概念：三元表达式根据状态切换文案；当前实现：检查中显示"检查中…" */}
              {checking ? '检查中…' : '检查更新'}
            </button>
          </div>
          {/* 官方概念：逻辑与 && 短路渲染，message 为空时不渲染；当前实现：检查反馈文案 */}
          {message && <p className={styles.message}>{message}</p>}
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
