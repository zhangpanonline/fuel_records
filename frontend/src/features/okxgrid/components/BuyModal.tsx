import { useMemo, useState, type FormEvent } from 'react'
import Modal from './Modal'
import { getErrorMessage } from '../api'
import type { CyclePayload, FeeType, GridConfig, GridPointState } from '../types'
import { gridSellPrice, previewBuy } from '../calc'
import { fmtInteger, fmtUsd, fromLocalInputValue, inputNumber, toLocalInputValue } from '../format'

interface BuyModalProps {
  config: GridConfig
  points: GridPointState[]
  presetPoint?: GridPointState
  onClose: () => void
  onSubmit: (payload: CyclePayload) => Promise<void>
}

export default function BuyModal({ config, points, presetPoint, onClose, onSubmit }: BuyModalProps) {
  const sortedPoints = useMemo(() => [...points].sort((a, b) => b.price - a.price), [points])
  const initialPoint = presetPoint ?? sortedPoints.find((p) => p.price === 1500) ?? sortedPoints[0]

  const [gridPrice, setGridPrice] = useState(initialPoint.price)
  const [investAmount, setInvestAmount] = useState(inputNumber(initialPoint.next_invest_amount))
  const [buyTime, setBuyTime] = useState(toLocalInputValue(new Date()))
  const [buyFeeType, setBuyFeeType] = useState<FeeType>('maker')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const point = sortedPoints.find((p) => p.price === gridPrice) ?? initialPoint
  const conflict = point.status === 'holding'

  const invest = Number(investAmount)
  const fillPrice = gridPrice
  const sellTarget = gridSellPrice(gridPrice)
  const preview = invest > 0 ? previewBuy(config, invest, fillPrice, buyFeeType) : null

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
      setError('投入金额必须大于 0')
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
        buy_fill_price: fillPrice,
        buy_fee_type: buyFeeType,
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
      subtitle={`网格点 ${gridPrice} U · 初始投入 ${config.initial_invest_amount} U 起，卖出后本金+盈利滚动`}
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
            <span>投入金额（USDT）</span>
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
              {point.cycle_count > 0 ? '（上次卖出回款：本金+盈利）' : '（该点初始投入）'}
            </small>
          </label>

          <label className="field">
            <span>买入时间</span>
            <input type="datetime-local" value={buyTime} onChange={(e) => setBuyTime(e.target.value)} />
          </label>

          <label className="field">
            <span>买入成交价（USDT · 固定）</span>
            <input type="number" value={gridPrice} disabled readOnly />
          </label>

          <label className="field">
            <span>买入手续费类型</span>
            <select value={buyFeeType} onChange={(e) => setBuyFeeType(e.target.value as FeeType)}>
              <option value="maker">挂单 Maker（0.08%）</option>
              <option value="taker">吃单 Taker（0.10%）</option>
            </select>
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
          <div className="preview-title">固定价格与手续费测算</div>
          <div className="preview-row">
            <span>买入成交价（固定）</span>
            <b>{fmtUsd(gridPrice)} U</b>
          </div>
          <div className="preview-row">
            <span>净 10% 卖出价（固定）</span>
            <b>{fmtInteger(sellTarget)} U</b>
          </div>
          <div className="preview-row">
            <span>买入手续费（{buyFeeType === 'maker' ? '挂单 0.08%' : '吃单 0.10%'}）</span>
            <b>{fmtUsd(preview?.buyFee, 4)} U</b>
          </div>
          <div className="preview-row">
            <span>实际买到数量</span>
            <b>{preview ? preview.buyQty.toFixed(6) : '—'} ETH</b>
          </div>
          <p className="preview-note">买入价与卖出价均按内置固定价格表执行，无需手动填写。</p>
        </div>

        {error ? <p className="alert error">{error}</p> : null}

        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn primary" disabled={submitting || conflict}>
            {submitting ? '保存中…' : '保存买入记录'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
