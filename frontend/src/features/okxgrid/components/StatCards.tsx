import type { Stats } from '../types'
import { fmtPct, fmtUsd } from '../format'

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
        <span className="stat-sub">平均循环收益率 {fmtPct(stats.avg_profit_rate)}</span>
      </div>

      <div className="stat-card">
        <span className="stat-label">总交易次数</span>
        <strong className="stat-value">
          {stats.total_trade_count}
          <small> 笔</small>
        </strong>
        <span className="stat-sub">
          买入 {stats.total_buy_count} 笔 · 卖出 {stats.total_sell_count} 笔
        </span>
      </div>

      <div className="stat-card">
        <span className="stat-label">总循环次数</span>
        <strong className="stat-value">
          {stats.total_cycle_count}
          <small> 次</small>
        </strong>
        <span className="stat-sub">各网格点已完成循环合计</span>
      </div>

      <div className="stat-card">
        <span className="stat-label">当前持仓</span>
        <strong className="stat-value">
          {stats.holding_count}
          <small> 个网格点</small>
        </strong>
        <span className="stat-sub">持仓投入 {fmtUsd(stats.holding_invest_amount)} U</span>
      </div>

      <div className="stat-card">
        <span className="stat-label">累计手续费</span>
        <strong className="stat-value">
          {fmtUsd(stats.total_fees)}
          <small> U</small>
        </strong>
        <span className="stat-sub">挂单 0.08% · 吃单 0.10%</span>
      </div>
    </section>
  )
}
