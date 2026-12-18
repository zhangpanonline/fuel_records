import { useMemo, useState } from 'react'
import type { Cycle } from '../types'
import { fmtDate, fmtPct, fmtTime, fmtUsd } from '../format'
import { compareValues, toggleSort, type SortState } from '../sort'

interface RecordsTableProps {
  cycles: Cycle[]
  onEdit: (cycle: Cycle) => void
  onSell: (cycle: Cycle) => void
  onDelete: (cycle: Cycle) => void
}

type RecordSortKey = 'status' | 'invest_amount' | 'buy_time' | 'sell_time' | 'profit'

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
    case 'profit':
      return cycle.profit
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
              <th>{header('买入时间', 'buy_time')}</th>
              <th>{header('卖出时间', 'sell_time')}</th>
              <th className="num">{header('净收益', 'profit')}</th>
              <th className="actions-col">操作</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((cycle) => (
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
                  <span className="trade-datetime">
                    <span>{fmtDate(cycle.buy_time)}</span>
                    <span className="trade-datetime-time">{fmtTime(cycle.buy_time)}</span>
                  </span>
                </td>
                <td>
                  {cycle.status === 'closed' ? (
                    <span className="trade-datetime">
                      <span>{fmtDate(cycle.sell_time)}</span>
                      <span className="trade-datetime-time">{fmtTime(cycle.sell_time)}</span>
                    </span>
                  ) : (
                    <span className="muted">— 持仓中</span>
                  )}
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
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
