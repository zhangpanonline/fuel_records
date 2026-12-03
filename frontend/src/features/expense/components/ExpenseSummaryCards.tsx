/** 记账摘要卡 — 6 个周期（当年/月/周 + 近一年/月/周），位于录入表单与历史记录之间。
 *  每张卡可点击，带 period 参数跳到统计页查看该区间的详细统计。 */
import { Link } from 'react-router-dom'
import type { MultiSummaryResponse } from '../types'
import type { SummaryPeriodKey } from '../expenseUtils'
import styles from './ExpenseSummaryCards.module.css'

interface Props {
  data: MultiSummaryResponse | null
}

/** v1 的 6 张卡顺序与标签，保持一致 */
const CARDS: { key: SummaryPeriodKey; label: string }[] = [
  { key: 'current_year', label: '当年' },
  { key: 'current_month', label: '当月' },
  { key: 'current_week', label: '当周' },
  { key: 'recent_year', label: '近一年' },
  { key: 'recent_month', label: '近一月' },
  { key: 'recent_week', label: '近一周' },
]

function formatAmount(v: number | undefined): string {
  return `¥${(v ?? 0).toFixed(2)}`
}

export default function ExpenseSummaryCards({ data }: Props) {
  return (
    <div className={styles.grid}>
      {CARDS.map(({ key, label }) => (
        <Link
          key={key}
          to={`/expense/stats?period=${key}`}
          className={styles.card}
          aria-label={`查看${label}统计`}
        >
          <span className={styles.amount}>{formatAmount(data?.[key])}</span>
          <span className={styles.label}>{label}</span>
          <span className={styles.arrow} aria-hidden="true">↗</span>
        </Link>
      ))}
    </div>
  )
}
