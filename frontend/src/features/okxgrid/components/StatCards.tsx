import type { Stats } from '../types'
import { fmtUsd } from '../format'

export default function StatCards({ stats }: { stats: Stats }) {
  const profitClass =
    stats.total_profit > 0 ? 'profit' : stats.total_profit < 0 ? 'loss' : ''

  return (
    <section className="stats-grid">
      <div className="stat-card">
        <span className="stat-label">累计总收益</span>
        <strong className={`stat-value ${profitClass}`}>
          {stats.total_profit > 0 ? '+' : ''}
          {fmtUsd(stats.total_profit)}
          <small> U</small>
        </strong>
      </div>

      <div className="stat-card">
        <span className="stat-label">总循环次数</span>
        <strong className="stat-value">
          {stats.total_cycle_count}
          <small> 次</small>
        </strong>
      </div>

      <div className="stat-card">
        <span className="stat-label">当前持仓</span>
        <strong className="stat-value">
          {stats.holding_count}
          <small> 个</small>
        </strong>
      </div>
    </section>
  )
}
