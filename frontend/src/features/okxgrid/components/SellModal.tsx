import { useState, type FormEvent } from 'react'
import Modal from './Modal'
import { getErrorMessage } from '../api'
import type { Cycle, SellPayload } from '../types'
import { gridSellPrice } from '../calc'
import {
  fmtDateTime,
  fmtInteger,
  fmtPct,
  fmtUsd,
  fromLocalInputValue,
  toLocalInputValue,
} from '../format'

interface SellModalProps {
  cycle: Cycle
  onClose: () => void
  onSubmit: (payload: SellPayload) => Promise<void>
}

export default function SellModal({ cycle, onClose, onSubmit }: SellModalProps) {
  const [sellTime, setSellTime] = useState(toLocalInputValue(new Date()))
  const [sellAmount, setSellAmount] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const amount = Number(sellAmount)
  const invest = cycle.invest_amount
  const profit = amount > 0 ? amount - invest : null
  const profitRate = profit !== null && invest > 0 ? profit / invest : null
  const meetsTarget = profitRate !== null ? profitRate >= 0.1 - 1e-9 : false

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (!(amount > 0)) {
      setError('卖出金额必须大于 0')
      return
    }
    if (!sellTime) {
      setError('请选择卖出时间')
      return
    }
    if (new Date(sellTime).getTime() < new Date(cycle.buy_time).getTime()) {
      setError('卖出时间不能早于买入时间')
      return
    }
    setSubmitting(true)
    try {
      await onSubmit({
        sell_time: fromLocalInputValue(sellTime),
        sell_amount: amount,
      })
    } catch (err) {
      setError(getErrorMessage(err, '保存失败'))
      setSubmitting(false)
    }
  }

  return (
    <Modal
      title="记录卖出"
      subtitle={`网格点 ${cycle.grid_price} U · 按实际到手金额计算，卖出后自动作为下一次买入金额`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="form">
        <div className="summary-grid">
          <div>
            <span>买入金额</span>
            <b>{fmtUsd(cycle.invest_amount)} U</b>
          </div>
          <div>
            <span>买入时间</span>
            <b>{fmtDateTime(cycle.buy_time)}</b>
          </div>
          <div>
            <span>买入价</span>
            <b>{fmtInteger(cycle.buy_fill_price)} U</b>
          </div>
          <div>
            <span>固定净 10% 卖出价</span>
            <b>{fmtInteger(gridSellPrice(cycle.grid_price))} U</b>
          </div>
        </div>

        <div className="form-grid">
          <label className="field">
            <span>卖出时间</span>
            <input type="datetime-local" value={sellTime} onChange={(e) => setSellTime(e.target.value)} />
          </label>

          <label className="field field-full">
            <span>卖出金额（USDT · 实际到手）</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={sellAmount}
              onChange={(e) => setSellAmount(e.target.value)}
              inputMode="decimal"
              placeholder="请输入实际到手金额"
            />
          </label>
        </div>

        <div className="preview">
          <div className="preview-title">收益测算（按实际到手金额）</div>
          <div className="preview-row">
            <span>买入金额</span>
            <b>{fmtUsd(invest)} U</b>
          </div>
          <div className="preview-row">
            <span>卖出金额（实际到手）</span>
            <b>{amount > 0 ? `${fmtUsd(amount)} U` : '—'}</b>
          </div>
          <div className="preview-row">
            <span>净收益</span>
            <b className={profit !== null && profit >= 0 ? 'profit' : 'loss'}>
              {profit !== null ? `${profit >= 0 ? '+' : ''}${fmtUsd(profit)} U` : '—'}
            </b>
          </div>
          <div className="preview-row">
            <span>净收益率</span>
            <b className={meetsTarget ? 'profit' : 'loss'}>{fmtPct(profitRate)}</b>
          </div>
          <div className="preview-row">
            <span>10% 净盈利校验</span>
            <span className={`badge ${meetsTarget ? 'ok' : 'fail'}`}>
              {meetsTarget ? '达标 ≥10%' : '未达标'}
            </span>
          </div>
        </div>

        {profitRate !== null && !meetsTarget ? (
          <p className="alert warn">
            当前净收益率为 {fmtPct(profitRate)}，低于 10% 目标。仍可保存，但会标记为「未达标」。
          </p>
        ) : null}

        {error ? <p className="alert error">{error}</p> : null}

        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn primary" disabled={submitting}>
            {submitting ? '保存中…' : '确认卖出'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
