/** 顶栏 — 全局唯一导航组件。首页显示品牌名，子页显示返回+标题，右侧齿轮进设置页。 */
import type { ReactNode } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import styles from './AppHeader.module.css'

interface Props {
  /** 首页传 true：显示品牌名、不显示返回箭头 */
  isHome?: boolean
  /** 子页标题 */
  title?: string
  /** 居中插槽（如 ETH 页实时行情） */
  center?: ReactNode
}

export default function AppHeader({ isHome = false, title, center }: Props) {
  const navigate = useNavigate()
  const location = useLocation()
  const onSettings = location.pathname === '/settings'

  // 有上一页就后退（如记账页六卡→统计页应回记账页）；直接打开子页时 key 为 'default'，回首页兜底
  function handleBack() {
    if (location.key === 'default') navigate('/', { replace: true })
    else navigate(-1)
  }

  return (
    <header className={styles.header}>
      <div className={styles.left}>
        {isHome ? (
          <span className={styles.brand}>Fuel Records</span>
        ) : (
          <>
            <button
              className={styles.back}
              onClick={handleBack}
              aria-label="返回"
            >
              ←
            </button>
            <span className={styles.title}>{title}</span>
          </>
        )}
      </div>
      {center ? <div className={styles.center}>{center}</div> : null}
      {!onSettings && (
        <button
          className={styles.settings}
          onClick={() => navigate('/settings')}
          aria-label="打开设置"
        >
          ⚙
        </button>
      )}
    </header>
  )
}
