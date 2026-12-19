import { useMemo, useState, type FormEvent } from 'react'
import Modal from './Modal'
import { getErrorMessage } from '../api'
import type { Cycle, CycleUpdatePayload, GridPointState } from '../types'
import { fmtPct, fmtUsd, fromLocalInputValue, inputNumber, toLocalInputValue } from '../format'

interface EditModalProps {
  cycle: Cycle
  points: GridPointState[]
  onClose: () => void
  onSubmit: (payload: CycleUpdatePayload) => Promise<void>
  onDelete?: () => void
}

export default function EditModal({
  cycle,
  points,
  onClose,
  onSubmit,
  onDelete,
}: EditModalProps) {
  const sortedPoints = useMemo(() => [...points].sort((a, b) => b.price - a.price), [points])

  const [gridPrice, setGridPrice] = useState(cycle.grid_price)
  const [investAmount, setInvestAmount] = useState(inputNumber(cycle.invest_amount))
  const [buyTime, setBuyTime] = useState(toLocalInputValue(cycle.buy_time))
  const [sellTime, setSellTime] = useState(cycle.sell_time ? toLocalInputValue(cycle.sell_time) : '')
  const [sellAmount, setSellAmount] = useState(() => {
    if (cycle.sell_amount != null) return inputNumber(cycle.sell_amount)
    if (cycle.status === 'closed' && cycle.sell_net != null) return inputNumber(cycle.sell_net)
    return ''
  })
  const [note, setNote] = useState(cycle.note ?? '')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const invest = Number(investAmount)
  const hasSellTime = sellTime.trim() !== ''
  const hasSellAmount = sellAmount.trim() !== ''
  const hasSell = hasSellTime && hasSellAmount
  const sellValue = Number(sellAmount)
  const profit = hasSell && invest > 0 && sellValue > 0 ? sellValue - invest : null
  const profitRate = profit !== null && invest > 0 ? profit / invest : null
  const meetsTarget = profitRate !== null ? profitRate >= 0.1 - 1e-9 : false

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (!(invest > 0)) {
      setError('买入金额必须大于 0')
      return
    }
    if (!buyTime) {
      setError('请选择买入时间')
      return
    }
    if (hasSellTime !== hasSellAmount) {
      setError('卖出时间与卖出金额必须同时填写或同时留空')
      return
    }
    if (hasSell) {
      if (new Date(sellTime).getTime() < new Date(buyTime).getTime()) {
        setError('卖出时间不能早于买入时间')
        return
      }
      if (!(sellValue > 0)) {
        setError('卖出金额必须大于 0')
        return
      }
    }

    setSubmitting(true)
    try {
      await onSubmit({
        grid_price: gridPrice,
        invest_amount: invest,
        buy_time: fromLocalInputValue(buyTime),
        buy_fill_price: gridPrice,
        sell_time: hasSell ? fromLocalInputValue(sellTime) : null,
        sell_amount: hasSell ? sellValue : null,
        sell_fill_price: null,
        note: note.trim() ? note.trim() : null,
      })
    } catch (err) {
      setError(getErrorMessage(err, '保存失败'))
      setSubmitting(false)
    }
  }

  return (
    <Modal title="交易记录" subtitle="可修改记录；持仓记录填写卖出时间与卖出金额即平仓，都留空则保持持仓" onClose={onClose}>
      <form onSubmit={handleSubmit} className="form">
        <div className="form-section-title">买入信息</div>
        <div className="form-grid">
          <label className="field">
            <span>挂单点价格</span>
            <select value={gridPrice} onChange={(e) => setGridPrice(Number(e.target.value))}>
              {sortedPoints.map((p) => (
                <option key={p.price} value={p.price}>
                  {p.price} U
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
          </label>

          <label className="field">
            <span>买入时间</span>
            <input type="datetime-local" value={buyTime} onChange={(e) => setBuyTime(e.target.value)} />
          </label>
        </div>

        <div className="form-section-title">卖出信息（留空表示持仓中）</div>
        <div className="form-grid">
          <label className="field">
            <span>卖出时间</span>
            <input
              type="datetime-local"
              value={sellTime}
              onChange={(e) => setSellTime(e.target.value)}
            />
          </label>

          <label className="field">
            <span>卖出金额（USDT · 实际到手）</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={sellAmount}
              onChange={(e) => setSellAmount(e.target.value)}
              inputMode="decimal"
            />
          </label>

          <label className="field field-full">
            <span>备注（可选）</span>
            <textarea
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="补充说明"
            />
          </label>
        </div>

        <div className="preview">
          <div className="preview-title">实时测算</div>
          {profit !== null && profitRate !== null ? (
            <>
              <div className="preview-row">
                <span>买入金额</span>
                <b>{fmtUsd(invest)} U</b>
              </div>
              <div className="preview-row">
                <span>卖出金额（实际到手）</span>
                <b>{fmtUsd(sellValue)} U</b>
              </div>
              <div className="preview-row">
                <span>净收益</span>
                <b className={profit >= 0 ? 'profit' : 'loss'}>
                  {profit >= 0 ? '+' : ''}
                  {fmtUsd(profit)} U（{fmtPct(profitRate)}）
                </b>
              </div>
              <div className="preview-row">
                <span>下一次买入金额</span>
                <b>{fmtUsd(sellValue)} U</b>
              </div>
              <div className="preview-row">
                <span>10% 净盈利校验</span>
                <span className={`badge ${meetsTarget ? 'ok' : 'fail'}`}>
                  {meetsTarget ? '达标 ≥10%' : '未达标'}
                </span>
              </div>
            </>
          ) : (
            <p className="preview-note">当前为持仓中（未填写完整卖出信息），暂不计算净收益。</p>
          )}
        </div>

        {error ? <p className="alert error">{error}</p> : null}

        <div className="modal-actions">
          {onDelete ? (
            <button type="button" className="btn danger" onClick={onDelete}>
              删除记录
            </button>
          ) : null}
          <button type="button" className="btn ghost" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn primary" disabled={submitting}>
            {submitting ? '保存中…' : '保存修改'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
