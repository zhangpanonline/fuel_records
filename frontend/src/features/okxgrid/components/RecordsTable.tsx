import type { Cycle } from '../types'
import { fmtDateTime, fmtDuration, fmtInteger, fmtPct, fmtPrice, fmtUsd } from '../format'

interface RecordsTableProps {
  cycles: Cycle[]
  onEdit: (cycle: Cycle) => void
  onSell: (cycle: Cycle) => void
  onDelete: (cycle: Cycle) => void
}

export default function RecordsTable({ cycles, onEdit, onSell, onDelete }: RecordsTableProps) {
  if (cycles.length === 0) {
    return (
      <div className="card empty-card">
        <p className="empty-title">还没有交易记录</p>
        <p className="empty-desc">
          在 OKX APP 手动挂单买入后，切换到「网格挂单点」点击对应点的「记录买入」；达标卖出后点击「记录卖出」。
        </p>
      </div>
    )
  }

  return (
    <div className="card table-card">
      <div className="table-scroll">
        <table className="data-table records-table">
          <thead>
            <tr>
              <th>网格点</th>
              <th>状态</th>
              <th className="num">投入金额</th>
              <th>买入（时间 / 成交价）</th>
              <th>卖出（时间 / 成交价）</th>
              <th className="num">手续费合计</th>
              <th className="num">净收益</th>
              <th>10% 校验</th>
              <th>循环周期</th>
              <th className="actions-col">操作</th>
            </tr>
          </thead>
          <tbody>
            {cycles.map((cycle) => {
              const feeTotal = cycle.buy_fee + (cycle.sell_fee ?? 0)
              return (
                <tr key={cycle.id} className={cycle.status === 'holding' ? 'row-holding' : ''}>
                  <td className="price-cell">
                    {fmtInteger(cycle.grid_price)}
                    <span className="unit"> U</span>
                  </td>
                  <td>
                    <span className={`badge ${cycle.status === 'holding' ? 'holding' : 'closed'}`}>
                      {cycle.status === 'holding' ? '持仓中' : '已平仓'}
                    </span>
                  </td>
                  <td className="num">
                    {fmtUsd(cycle.invest_amount)}
                    <span className="muted"> U</span>
                  </td>
                  <td>
                    <div className="cell-main">
                      {fmtDateTime(cycle.buy_time)}
                      <span className="fee-tag">
                        {cycle.buy_fee_type === 'maker' ? '挂单 0.08%' : '吃单 0.10%'}
                      </span>
                    </div>
                    <div className="cell-sub">
                      成交价 <b>{fmtPrice(cycle.buy_fill_price)}</b> · 数量 {cycle.buy_qty.toFixed(6)} ETH
                    </div>
                  </td>
                  <td>
                    {cycle.status === 'closed' ? (
                      <>
                        <div className="cell-main">
                          {fmtDateTime(cycle.sell_time)}
                          <span className="fee-tag">
                            {cycle.sell_fee_type === 'maker' ? '挂单 0.08%' : '吃单 0.10%'}
                          </span>
                        </div>
                        <div className="cell-sub">
                          成交价 <b>{fmtPrice(cycle.sell_fill_price)}</b>
                        </div>
                      </>
                    ) : (
                      <span className="muted">— 持仓中</span>
                    )}
                  </td>
                  <td className="num">
                    {fmtUsd(feeTotal, 4)}
                    <div className="cell-sub">
                      买 {fmtUsd(cycle.buy_fee, 4)} / 卖 {cycle.sell_fee != null ? fmtUsd(cycle.sell_fee, 4) : '—'}
                    </div>
                  </td>
                  <td className="num">
                    {cycle.status === 'closed' && cycle.profit != null ? (
                      <>
                        <span className={cycle.profit >= 0 ? 'profit' : 'loss'}>
                          {cycle.profit >= 0 ? '+' : ''}
                          {fmtUsd(cycle.profit)} U
                        </span>
                        <div className="cell-sub">{fmtPct(cycle.profit_rate)}</div>
                      </>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td>
                    {cycle.status === 'closed' ? (
                      <span className={`badge ${cycle.meets_target ? 'ok' : 'fail'}`}>
                        {cycle.meets_target ? '达标 ≥10%' : '未达标'}
                      </span>
                    ) : (
                      <>
                        <span className="badge pending">持仓中</span>
                        <div className="cell-sub">目标卖价 {fmtPrice(cycle.target_sell_price_maker)}</div>
                      </>
                    )}
                  </td>
                  <td>{cycle.status === 'closed' ? fmtDuration(cycle.cycle_duration_seconds) : <span className="muted">—</span>}</td>
                  <td className="actions-col">
                    <div className="row-actions">
                      {cycle.status === 'holding' ? (
                        <button type="button" className="btn primary sm" onClick={() => onSell(cycle)}>
                          记录卖出
                        </button>
                      ) : null}
                      <button type="button" className="btn ghost sm" onClick={() => onEdit(cycle)}>
                        编辑
                      </button>
                      <button type="button" className="btn danger sm" onClick={() => onDelete(cycle)}>
                        删除
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
