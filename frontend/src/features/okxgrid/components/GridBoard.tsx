import { Fragment, useMemo, useState } from 'react'
import type { Cycle, GridConfig, GridPointState } from '../types'
import { ceil2, targetSellPrice } from '../calc'
import { fmtAmount, fmtDate, fmtInteger, fmtTime, fmtUsd } from '../format'
import { compareValues, toggleSort, type SortState } from '../sort'
import RecordsTable from './RecordsTable'

interface GridBoardProps {
  config: GridConfig
  points: GridPointState[]
  cycles: Cycle[]
  onManage: () => void
  onToggleActive: (point: GridPointState) => void
}

type GridSortKey =
  | 'price'
  | 'cycle_count'
  | 'next_invest_amount'
  | 'last_trade'
  | 'total_profit'

interface GridRow {
  point: GridPointState
  cycles: Cycle[]
  lastTradeTime: string | null
}

function latestTradeTime(cycles: Cycle[]): string | null {
  let latest: string | null = null
  let latestTs = -Infinity
  for (const cycle of cycles) {
    const candidate = cycle.sell_time ?? cycle.buy_time
    const ts = new Date(candidate).getTime()
    if (ts > latestTs) {
      latestTs = ts
      latest = candidate
    }
  }
  return latest
}

function sortValue(row: GridRow, key: GridSortKey): number | null {
  const { point } = row
  switch (key) {
    case 'price':
      return point.price
    case 'cycle_count':
      return point.cycle_count
    case 'next_invest_amount':
      return point.next_invest_amount
    case 'last_trade':
      return row.lastTradeTime ? new Date(row.lastTradeTime).getTime() : null
    case 'total_profit':
      return point.total_profit
  }
}

/** 该挂单点的目标卖出价位：持仓按实际买入成交价，空仓按网格挂单价（均按挂单买卖 10% 目标）。 */
function sellTargetPrice(point: GridPointState, config: GridConfig): number {
  if (point.holding_cycle) {
    return ceil2(point.holding_cycle.target_sell_price_maker)
  }
  return ceil2(targetSellPrice(config, point.price, 'maker', 'maker'))
}

export default function GridBoard({
  config,
  points,
  cycles,
  onManage,
  onToggleActive,
}: GridBoardProps) {
  const [sort, setSort] = useState<SortState<GridSortKey>>({ key: 'price', dir: 'desc' })
  const [expandedPrice, setExpandedPrice] = useState<number | null>(null)

  const cyclesByPrice = useMemo(() => {
    const map = new Map<number, Cycle[]>()
    for (const cycle of cycles) {
      const list = map.get(cycle.grid_price) ?? []
      list.push(cycle)
      map.set(cycle.grid_price, list)
    }
    return map
  }, [cycles])

  const rows = useMemo<GridRow[]>(
    () =>
      points.map((point) => {
        const pointCycles = cyclesByPrice.get(point.price) ?? []
        return { point, cycles: pointCycles, lastTradeTime: latestTradeTime(pointCycles) }
      }),
    [points, cyclesByPrice],
  )

  const sorted = useMemo(
    () =>
      [...rows].sort((a, b) =>
        compareValues(sortValue(a, sort.key), sortValue(b, sort.key), sort.dir),
      ),
    [rows, sort],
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
      <div className="board-toolbar">
        <button type="button" className="btn primary sm" onClick={onManage}>
          管理记录
        </button>
      </div>
      <div className="table-scroll">
        <div className="grid-table">
          <div className="grid-row grid-head">
            <div className="cell led-col" aria-label="挂单状态" />
            <div className="cell">{header('挂单点', 'price')}</div>
            <div className="cell num">{header('次数', 'cycle_count')}</div>
            <div className="cell num">{header('投入金额', 'next_invest_amount')}</div>
            <div className="cell">{header('最近交易时间', 'last_trade')}</div>
            <div className="cell num">{header('收益', 'total_profit')}</div>
          </div>
          {sorted.map((row) => {
            const { point, cycles: pointCycles, lastTradeTime } = row
            const holding = point.holding_cycle
            const expanded = expandedPrice === point.price
            return (
              <Fragment key={point.price}>
                <div
                  className={`grid-row ${holding ? 'row-holding' : ''} ${expanded ? 'row-expanded' : ''} row-expandable`}
                  onClick={() => setExpandedPrice(expanded ? null : point.price)}
                >
                  <div className="cell led-col">
                    <button
                      type="button"
                      className={`led ${point.is_active ? 'led-on' : 'led-off'}`}
                      title={
                        point.is_active
                          ? '进行中（有挂单在途），点击标记为中断'
                          : '已中断，点击标记为进行中'
                      }
                      aria-label={
                        point.is_active ? '进行中，点击标记中断' : '已中断，点击标记进行中'
                      }
                      onClick={(event) => {
                        event.stopPropagation()
                        const next = !point.is_active
                        const ok = window.confirm(
                          next
                            ? `确认 ${fmtInteger(point.price)} U 网格点已挂好下一笔委托，标记为进行中（绿灯）？`
                            : `确认将 ${fmtInteger(point.price)} U 网格点标记为中断（红灯）？`,
                        )
                        if (ok) onToggleActive(point)
                      }}
                    />
                  </div>
                  <div className="cell price-cell">
                    <span className="price-main">
                      {fmtInteger(point.price)}
                      <span className="unit"> U</span>
                    </span>
                    <span className="price-sell">
                      {fmtUsd(sellTargetPrice(point, config))}
                      <span className="unit"> U</span>
                    </span>
                  </div>
                  <div className="cell num">
                    {point.cycle_count}
                    <span className="muted"> 次</span>
                  </div>
                  <div className="cell num">
                    {holding ? fmtAmount(point.next_invest_amount) : fmtUsd(point.next_invest_amount)}
                    <span className="muted"> U</span>
                  </div>
                  <div className="cell">
                    {lastTradeTime ? (
                      <span className="trade-datetime">
                        <span>{fmtDate(lastTradeTime)}</span>
                        <span className="trade-datetime-time">{fmtTime(lastTradeTime)}</span>
                      </span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </div>
                  <div className={`cell num ${point.total_profit > 0 ? 'profit' : point.total_profit < 0 ? 'loss' : ''}`}>
                    {fmtUsd(point.total_profit)}
                  </div>
                </div>
                {expanded ? (
                  <div className="point-expand-row">
                    <RecordsTable cycles={pointCycles} />
                  </div>
                ) : null}
              </Fragment>
            )
          })}
        </div>
      </div>
    </div>
  )
}
