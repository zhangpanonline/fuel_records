import { useMemo, useState } from 'react'
import type { Cycle, GridPointState } from '../types'
import { fmtAmount, fmtDateTime, fmtInteger, fmtPrice, fmtUsd } from '../format'
import { compareValues, toggleSort, type SortState } from '../sort'

interface GridBoardProps {
  points: GridPointState[]
  onBuy: (point: GridPointState) => void
  onSell: (cycle: Cycle) => void
  onEdit: (cycle: Cycle) => void
}

type GridSortKey =
  | 'price'
  | 'status'
  | 'cycle_count'
  | 'next_invest_amount'
  | 'holding'
  | 'total_profit'

function sortValue(point: GridPointState, key: GridSortKey): number | null {
  switch (key) {
    case 'price':
      return point.price
    case 'status':
      return point.holding_cycle ? 1 : 0
    case 'cycle_count':
      return point.cycle_count
    case 'next_invest_amount':
      return point.next_invest_amount
    case 'holding':
      return point.holding_cycle?.buy_fill_price ?? null
    case 'total_profit':
      return point.total_profit
  }
}

export default function GridBoard({ points, onBuy, onSell, onEdit }: GridBoardProps) {
  const [sort, setSort] = useState<SortState<GridSortKey>>({ key: 'price', dir: 'desc' })

  const sorted = useMemo(
    () =>
      [...points].sort((a, b) =>
        compareValues(sortValue(a, sort.key), sortValue(b, sort.key), sort.dir),
      ),
    [points, sort],
  )

  function header(label: string, key: GridSortKey) {
    return (
      <button type="button" className="th-sort" onClick={() => setSort((s) => toggleSort(s, key))}>
        {label}
        {sort.key === key ? (
          <span className="sort-arrow">{sort.dir === 'desc' ? '▼' : '▲'}</span>
        ) : null}
      </button>
    )
  }

  return (
    <div className="card table-card">
      <div className="table-scroll">
        <table className="data-table grid-table">
          <thead>
            <tr>
              <th>{header('挂单点', 'price')}</th>
              <th>{header('状态', 'status')}</th>
              <th className="num">{header('循环次数', 'cycle_count')}</th>
              <th className="num">{header('投入金额', 'next_invest_amount')}</th>
              <th>{header('持仓概要（买入 / 目标卖出价）', 'holding')}</th>
              <th className="num">{header('该点累计收益', 'total_profit')}</th>
              <th className="actions-col">操作</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((point) => {
              const holding = point.holding_cycle
              return (
                <tr key={point.price} className={holding ? 'row-holding' : ''}>
                  <td className="price-cell">
                    {fmtInteger(point.price)}
                    <span className="unit"> U</span>
                  </td>
                  <td>
                    <span className={`badge ${holding ? 'holding' : 'idle'}`}>
                      {holding ? '持仓中' : '空仓'}
                    </span>
                  </td>
                  <td className="num">
                    {point.cycle_count}
                    <span className="muted"> 次</span>
                  </td>
                  <td className="num">
                    {holding ? fmtAmount(point.next_invest_amount) : fmtUsd(point.next_invest_amount)}
                    <span className="muted"> U</span>
                    <div className="cell-sub">{holding ? '持仓金额' : '下次投入'}</div>
                  </td>
                  <td>
                    {holding ? (
                      <div className="holding-brief">
                        <div>
                          买入 <b>{fmtPrice(holding.buy_fill_price)}</b>
                          <span className="muted"> · {fmtDateTime(holding.buy_time)}</span>
                        </div>
                        <div className="target-line">
                          目标卖价{' '}
                          <b title={`吃单卖出目标价 ${fmtPrice(holding.target_sell_price_taker)} U`}>
                            {fmtPrice(holding.target_sell_price_maker)}
                          </b>
                          <span className="muted">（挂单+10%净）</span>
                        </div>
                      </div>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className={`num ${point.total_profit > 0 ? 'profit' : point.total_profit < 0 ? 'loss' : ''}`}>
                    {point.total_profit > 0 ? '+' : ''}
                    {fmtUsd(point.total_profit)}
                  </td>
                  <td className="actions-col">
                    <div className="row-actions">
                      {holding ? (
                        <>
                          <button type="button" className="btn primary sm" onClick={() => onSell(holding)}>
                            记录卖出
                          </button>
                          <button type="button" className="btn ghost sm" onClick={() => onEdit(holding)}>
                            编辑
                          </button>
                        </>
                      ) : (
                        <button type="button" className="btn primary sm" onClick={() => onBuy(point)}>
                          记录买入
                        </button>
                      )}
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
