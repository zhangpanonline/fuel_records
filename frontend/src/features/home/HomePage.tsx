/** 九宫格首页 — 唯一总入口。三格真实（记账/油耗/ETH），六格占位。只做分发，无业务逻辑。 */
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import AppHeader from '@/shared/ui/AppHeader'
import Icon, { type IconName } from '@/shared/ui/Icon'
import { useUpdate } from '@/app/updateContext'
import styles from './HomePage.module.css'

type Cell = {
  label: string
  icon: IconName
  path?: string
}

const cells: Cell[] = [
  { label: '记账', icon: 'wallet', path: '/expense' },
  { label: '油耗', icon: 'fuel', path: '/fuel' },
  { label: 'ETH', icon: 'eth', path: '/okx-grid' },
  { label: '统计', icon: 'chart' },
  { label: '车辆', icon: 'car' },
  { label: '分类', icon: 'tag' },
  { label: '预测', icon: 'spark' },
  { label: '备份', icon: 'backup' },
  { label: '更多', icon: 'more' },
]

export default function HomePage() {
  const navigate = useNavigate()
  const { triggerCheck } = useUpdate()

  // 每次进入/回到首页都主动检查更新（不依赖应用冷启动或回前台事件）
  useEffect(() => {
    void triggerCheck()
  }, [triggerCheck])

  return (
    <div className="page">
      <AppHeader isHome />
      <main className={styles.main}>
        <p className={styles.tagline}>记录每一程，算清每一笔</p>
        <div className={styles.grid}>
          {cells.map((cell) =>
            cell.path ? (
              <button
                key={cell.label}
                data-home-cell={cell.label}
                className={`${styles.cell} ${styles.active}`}
                onClick={() => navigate(cell.path!)}
              >
                <Icon name={cell.icon} className={styles.icon} />
                <span className={styles.label}>{cell.label}</span>
              </button>
            ) : (
              <div
                key={cell.label}
                data-home-cell={cell.label}
                className={`${styles.cell} ${styles.placeholder}`}
                aria-disabled="true"
              >
                <Icon name={cell.icon} className={styles.icon} />
                <span className={styles.label}>{cell.label}</span>
              </div>
            ),
          )}
        </div>
      </main>
    </div>
  )
}
