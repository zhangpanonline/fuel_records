import { useMemo, useState } from 'react'
import type { Cycle } from '../types'
import { fmtDateTime, fmtDuration, fmtPct, fmtPrice, fmtUsd } from '../format'
import { compareValues, toggleSort, type SortState } from '../sort'

interface RecordsTableProps {
  cycles: Cycle[]
  onEdit: (cycle: Cycle) => void
  onSell: (cycle: Cycle) => void
  onDelete: (cycle: Cycle) => void
}

type RecordSortKey =
  | 'status'
  | 'invest_amount'
  | 'buy_time'
  | 'sell_time'
  | 'fee_total'
  | 'profit'
  | 'target'
  | 'duration'

function sortValue(cycle: Cycle, key: RecordSortKey): number | null {
  switch (key) {
    case 'status':
      return cycle.status === 'holding' ? 1 : 0
    case 'invest_amount':
      return cycle.invest_amount
    case 'buy_time':
      return new Date(cycle.buy_time).getTime()
    case 'sell_time':
      return cycle.sell_time ? new Date(cycle.sell_time).getTime() : null
    case 'fee_total':
      return cycle.buy_fee + (cycle.sell_fee ?? 0)
    case 'profit':
      return cycle.profit
    case 'target':
      return cycle.meets_target === null ? null : cycle.meets_target ? 1 : 0
    case 'duration':
      return cycle.cycle_duration_seconds
  }
}

/** 展开某挂单点后显示的该点交易记录明细（默认保持接口顺序，点表头可切换排序）。 */
export default function RecordsTable({ cycles, onEdit, onSell, onDelete }: RecordsTableProps) {
  const [sort, setSort] = useState<SortState<RecordSortKey> | null>(null)

  const sorted = useMemo(() => {
    if (!sort) return cycles
    return [...cycles].sort((a, b) =>
      compareValues(sortValue(a, sort.key), sortValue(b, sort.key), sort.dir),
    )
  }, [cycles, sort])

  function header(label: string, key: RecordSortKey) {
    return (
      <button type="button" className="th-sort" onClick={() => setSort((s) => toggleSort(s, key))}>
        {label}
        {sort?.key === key ? (
          <span className="sort-arrow">{sort.dir === 'desc' ? '▼' : '▲'}</span>
        ) : null}
      </button>
    )
  }

  if (cycles.length === 0) {
    return <div className="point-records-empty">该挂单点暂无交易记录</div>
  }

  return (
    <div className="point-records">
      <div className="point-records-title">该挂单点交易记录（{cycles.length}）</div>
      <div className="table-scroll">
        <table className="data-table records-table">
          <thead>
            <tr>
              <th>{header('状态', 'status')}</th>
              <th className="num">{header('投入金额', 'invest_amount')}</th>
              <th>{header('买入（时间 / 成交价）', 'buy_time')}</th>
              <th>{header('卖出（时间 / 成交价）', 'sell_time')}</th>
              <th className="num">{header('手续费合计', 'fee_total')}</th>
              <th className="num">{header('净收益', 'profit')}</th>
              <th>{header('10% 校验', 'target')}</th>
              <th>{header('循环周期', 'duration')}</th>
              <th className="actions-col">操作</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((cycle) => {
              const feeTotal = cycle.buy_fee + (cycle.sell_fee ?? 0)
              return (
                <tr key={cycle.id} className={cycle.status === 'holding' ? 'row-holding' : ''}>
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
