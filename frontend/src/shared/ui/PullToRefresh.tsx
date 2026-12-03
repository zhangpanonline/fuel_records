/**
 * 下拉刷新 — 触屏在页面顶部下拉超过阈值即触发刷新。
 * 比 v1 克制：无 skeleton 切换（Query 的 isFetching 自己会显示状态），只保留下拉指示器。
 * 依赖垂直手势（水平为主时放弃，避免与横向滑动冲突）。
 */
import { useState, useRef, useCallback, type ReactNode, type TouchEvent } from 'react'
import styles from './PullToRefresh.module.css'

interface Props {
  onRefresh: () => Promise<unknown>
  children: ReactNode
}

const THRESHOLD = 56 // 触发刷新的下拉距离
const MAX_PULL = 90

export default function PullToRefresh({ onRefresh, children }: Props) {
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const startY = useRef(0)
  const startX = useRef(0)
  const active = useRef(false)
  const pullRef = useRef(0)

  const handleTouchStart = useCallback((e: TouchEvent) => {
    if (window.scrollY > 5) return // 不在顶部不拦截
    startY.current = e.touches[0].clientY
    startX.current = e.touches[0].clientX
    active.current = true
  }, [])

  const handleTouchMove = useCallback((e: TouchEvent) => {
    if (!active.current || refreshing) return
    const dy = e.touches[0].clientY - startY.current
    const dx = e.touches[0].clientX - startX.current
    if (dy <= 0 || Math.abs(dx) > Math.abs(dy) * 0.6) {
      active.current = false
      pullRef.current = 0
      setPull(0)
      return
    }
    const dist = Math.min(dy * 0.45, MAX_PULL)
    pullRef.current = dist
    setPull(dist)
  }, [refreshing])

  const handleTouchEnd = useCallback(async () => {
    if (!active.current) return
    active.current = false
    if (pullRef.current >= THRESHOLD) {
      setRefreshing(true)
      setPull(48)
      try {
        await onRefresh()
      } finally {
        setRefreshing(false)
        pullRef.current = 0
        setPull(0)
      }
    } else {
      pullRef.current = 0
      setPull(0)
    }
  }, [onRefresh])

  return (
    <div className={styles.wrap} onTouchStart={handleTouchStart} onTouchMove={handleTouchMove} onTouchEnd={handleTouchEnd}>
      <div
        className={styles.indicator}
        style={{ height: refreshing ? 48 : pull, opacity: refreshing ? 1 : Math.min(pull / 40, 1) }}
      >
        <span className={`${styles.spinner} ${refreshing ? styles.spinning : ''}`} />
        <span className={styles.text}>{refreshing ? '刷新中…' : pull >= THRESHOLD ? '松开刷新' : '下拉刷新'}</span>
      </div>
      {children}
    </div>
  )
}
