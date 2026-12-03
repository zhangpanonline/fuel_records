/** 登录页 — 骨架阶段可输入任意账号密码进入，后续接真实认证。 */
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { setToken } from '@/shared/api/client'
import { useAuthStore } from '@/store/auth'
import styles from './LoginPage.module.css'

export default function LoginPage() {
  const navigate = useNavigate()
  const login = useAuthStore((s) => s.login)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    // 骨架阶段：任意输入即登录，后续替换为真实接口
    const token = `dev-${Date.now()}`
    setToken(token)
    login(token)
    navigate('/', { replace: true })
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.card}>
        <h1 className={styles.brand}>Fuel Records</h1>
        <p className={styles.sub}>记录每一程，算清每一笔</p>
        <form onSubmit={handleSubmit}>
          <input
            className={styles.input}
            placeholder="用户名"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <input
            className={styles.input}
            type="password"
            placeholder="密码"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button className="btn-primary" type="submit" style={{ width: '100%' }}>
            进入
          </button>
        </form>
        <p className={styles.hint}>骨架阶段：任意账号密码即可进入</p>
      </div>
    </div>
  )
}
