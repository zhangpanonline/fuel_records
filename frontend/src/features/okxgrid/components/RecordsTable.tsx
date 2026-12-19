import { useMemo, useState } from 'react'
import type { Cycle } from '../types'
import { fmtDate, fmtTime, fmtUsd } from '../format'
import { compareValues, toggleSort, type SortState } from '../sort'

interface RecordsTableProps {
  cycles: Cycle[]
  title?: string
  emptyText?: string
  onEdit?: (cycle: Cycle) => void
  onAdd?: () => void
}

type RecordSortKey = 'status' | 'invest_amount' | 'buy_time' | 'sell_time'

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
  }
}

/** 交易记录明细（默认保持接口顺序，点表头可切换排序；传入 onEdit 时点击行可编辑）。 */
export default function RecordsTable({ cycles, title, emptyText, onEdit, onAdd }: RecordsTableProps) {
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

  return (
    <div className="point-records">
      <div className="point-records-head">
        <div className="point-records-title">{title ?? `该挂单点交易记录（${cycles.length}）`}</div>
        {onAdd ? (
          <button
            type="button"
            className="add-record-btn"
            onClick={onAdd}
            title="增加持仓记录"
            aria-label="增加持仓记录"
          >
            +
          </button>
        ) : null}
      </div>
      {cycles.length === 0 ? (
        <div className="point-records-empty">{emptyText ?? '该挂单点暂无交易记录'}</div>
      ) : (
      <div className="table-scroll">
        <div className="records-grid">
          <div className="grid-row grid-head">
            <div className="cell">{header('状态', 'status')}</div>
            <div className="cell num">{header('投入金额', 'invest_amount')}</div>
            <div className="cell">{header('买入时间', 'buy_time')}</div>
            <div className="cell">{header('卖出时间', 'sell_time')}</div>
          </div>
          {sorted.map((cycle) => (
            <div
              key={cycle.id}
              className={`grid-row ${onEdit ? 'record-row ' : ''}${cycle.status === 'holding' ? 'row-holding' : ''}`}
              onClick={onEdit ? () => onEdit(cycle) : undefined}
            >
              <div className="cell">
                <span className={`badge ${cycle.status === 'holding' ? 'holding' : 'closed'}`}>
                  {cycle.status === 'holding' ? '持仓中' : '已平仓'}
                </span>
              </div>
              <div className="cell num">
                {fmtUsd(cycle.invest_amount)}
                <span className="muted"> U</span>
              </div>
              <div className="cell">
                <span className="trade-datetime">
                  <span>{fmtDate(cycle.buy_time)}</span>
                  <span className="trade-datetime-time">{fmtTime(cycle.buy_time)}</span>
                </span>
              </div>
              <div className="cell">
                {cycle.status === 'closed' ? (
                  <span className="trade-datetime">
                    <span>{fmtDate(cycle.sell_time)}</span>
                    <span className="trade-datetime-time">{fmtTime(cycle.sell_time)}</span>
                  </span>
                ) : (
                  <span className="muted">—</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
      )}
    </div>
  )
}
