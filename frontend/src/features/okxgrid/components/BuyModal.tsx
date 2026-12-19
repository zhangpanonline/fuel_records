import { useMemo, useState, type FormEvent } from 'react'
import Modal from './Modal'
import { getErrorMessage } from '../api'
import type { CyclePayload, GridPointState } from '../types'
import { gridSellPrice } from '../calc'
import { fmtInteger, fmtUsd, fromLocalInputValue, inputNumber, toLocalInputValue } from '../format'

interface BuyModalProps {
  points: GridPointState[]
  presetPoint?: GridPointState
  onClose: () => void
  onSubmit: (payload: CyclePayload) => Promise<void>
}

export default function BuyModal({ points, presetPoint, onClose, onSubmit }: BuyModalProps) {
  const sortedPoints = useMemo(() => [...points].sort((a, b) => b.price - a.price), [points])
  const initialPoint = presetPoint ?? sortedPoints.find((p) => p.price === 1500) ?? sortedPoints[0]

  const [gridPrice, setGridPrice] = useState(initialPoint.price)
  const [investAmount, setInvestAmount] = useState(inputNumber(initialPoint.next_invest_amount))
  const [buyTime, setBuyTime] = useState(toLocalInputValue(new Date()))
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const point = sortedPoints.find((p) => p.price === gridPrice) ?? initialPoint
  const conflict = point.status === 'holding'

  const invest = Number(investAmount)
  const sellTarget = gridSellPrice(gridPrice)

  function handleGridChange(nextPrice: number) {
    setGridPrice(nextPrice)
    const nextPoint = sortedPoints.find((p) => p.price === nextPrice)
    if (nextPoint) {
      setInvestAmount(inputNumber(nextPoint.next_invest_amount))
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (conflict) {
      setError('该网格点当前有持仓中的记录，请先记录卖出，或编辑/删除原记录')
      return
    }
    if (!(invest > 0)) {
      setError('买入金额必须大于 0')
      return
    }
    if (!buyTime) {
      setError('请选择买入时间')
      return
    }
    setSubmitting(true)
    try {
      await onSubmit({
        grid_price: gridPrice,
        invest_amount: invest,
        buy_time: fromLocalInputValue(buyTime),
        buy_fill_price: gridPrice,
        note: note.trim() ? note.trim() : null,
      })
    } catch (err) {
      setError(getErrorMessage(err, '保存失败'))
      setSubmitting(false)
    }
  }

  return (
    <Modal
      title="记录买入"
      subtitle={`网格点 ${gridPrice} U（固定买入价）· 固定净 10% 卖出价 ${sellTarget} U`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="form">
        <div className="form-grid">
          <label className="field">
            <span>挂单点价格</span>
            <select value={gridPrice} onChange={(e) => handleGridChange(Number(e.target.value))}>
              {sortedPoints.map((p) => (
                <option key={p.price} value={p.price}>
                  {p.price} U
                  {p.status === 'holding'
                    ? ' · 持仓中'
                    : p.cycle_count > 0
                      ? ` · 已循环 ${p.cycle_count} 次`
                      : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>买入金额（USDT · 实际支出）</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={investAmount}
              onChange={(e) => setInvestAmount(e.target.value)}
              inputMode="decimal"
            />
            <small className="field-hint">
              默认 {point.next_invest_amount} U
              {point.cycle_count > 0 ? '（上次卖出到手金额）' : '（该点初始投入）'}
            </small>
          </label>

          <label className="field">
            <span>买入时间</span>
            <input type="datetime-local" value={buyTime} onChange={(e) => setBuyTime(e.target.value)} />
          </label>

          <label className="field">
            <span>备注（可选）</span>
            <input
              type="text"
              maxLength={500}
              placeholder="例如：OKX APP 限价单"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        </div>

        {conflict ? (
          <p className="alert warn">
            该网格点当前有持仓中的记录，无法再记录新的买入。请先记录卖出，或编辑/删除原记录。
          </p>
        ) : null}

        <div className="preview">
          <div className="preview-title">买入信息</div>
          <div className="preview-row">
            <span>买入金额（实际支出）</span>
            <b>{invest > 0 ? `${fmtUsd(invest)} U` : '—'}</b>
          </div>
          <div className="preview-row">
            <span>固定买入价</span>
            <b>{fmtInteger(gridPrice)} U</b>
          </div>
          <div className="preview-row">
            <span>固定净 10% 卖出价</span>
            <b>{fmtInteger(sellTarget)} U</b>
          </div>
        </div>

        {error ? <p className="alert error">{error}</p> : null}

        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn primary" disabled={submitting}>
            {submitting ? '保存中…' : '确认买入'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
