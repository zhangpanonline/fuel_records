import { useMemo, useState } from 'react'
import type { Cycle, GridPointState } from '../types'
import { fmtInteger } from '../format'
import Modal from './Modal'
import RecordsTable from './RecordsTable'

interface ManageModalProps {
  points: GridPointState[]
  cycles: Cycle[]
  onClose: () => void
  onBuy: (point: GridPointState) => void
  onSell: (cycle: Cycle) => void
  onEdit: (cycle: Cycle) => void
}

/** 交易记录管理弹窗：统一新增买入/卖出，并可点击任意历史记录修改或删除。 */
export default function ManageModal({
  points,
  cycles,
  onClose,
  onBuy,
  onSell,
  onEdit,
}: ManageModalProps) {
  const sortedPoints = useMemo(() => [...points].sort((a, b) => b.price - a.price), [points])
  const initialPoint =
    sortedPoints.find((p) => p.status === 'holding') ??
    sortedPoints.find((p) => p.price === 1500) ??
    sortedPoints[0]

  const [gridPrice, setGridPrice] = useState(initialPoint?.price ?? 0)
  const point = sortedPoints.find((p) => p.price === gridPrice) ?? initialPoint
  const holding = point?.holding_cycle

  const sortedCycles = useMemo(
    () =>
      [...cycles].sort((a, b) => {
        const ta = new Date(a.sell_time ?? a.buy_time).getTime()
        const tb = new Date(b.sell_time ?? b.buy_time).getTime()
        return tb - ta
      }),
    [cycles],
  )

  return (
    <Modal
      title="管理交易记录"
      subtitle="统一新增买入/卖出记录；点击下方任意记录可修改或删除"
      onClose={onClose}
    >
      {point ? (
        <>
          <div className="form-section-title">新增记录</div>
          <div className="manage-add">
            <label className="field">
              <span>挂单点价格</span>
              <select value={gridPrice} onChange={(e) => setGridPrice(Number(e.target.value))}>
                {sortedPoints.map((p) => (
                  <option key={p.price} value={p.price}>
                    {fmtInteger(p.price)} U
                    {p.status === 'holding'
                      ? ' · 持仓中'
                      : p.cycle_count > 0
                        ? ` · 已循环 ${p.cycle_count} 次`
                        : ''}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn primary"
              onClick={() => (holding ? onSell(holding) : onBuy(point))}
            >
              {holding ? '记录卖出' : '记录买入'}
            </button>
          </div>
          <div className="form-section-title">修改记录</div>
          <RecordsTable
            cycles={sortedCycles}
            title={`全部交易记录（${sortedCycles.length}，点击行修改）`}
            emptyText="暂无交易记录"
            onEdit={onEdit}
          />
        </>
      ) : (
        <div className="point-records-empty">暂无挂单点数据</div>
      )}
      <div className="modal-actions">
        <button type="button" className="btn ghost" onClick={onClose}>
          关闭
        </button>
      </div>
    </Modal>
  )
}
