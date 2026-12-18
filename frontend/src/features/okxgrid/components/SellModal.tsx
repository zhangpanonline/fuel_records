import { useState, type FormEvent } from 'react'
import Modal from './Modal'
import { getErrorMessage } from '../api'
import type { Cycle, FeeType, GridConfig, SellPayload } from '../types'
import { ceil2, previewSell, targetSellPrice } from '../calc'
import {
  fmtDateTime,
  fmtPct,
  fmtPrice,
  fmtUsd,
  fromLocalInputValue,
  toLocalInputValue,
} from '../format'

interface SellModalProps {
  config: GridConfig
  cycle: Cycle
  onClose: () => void
  onSubmit: (payload: SellPayload) => Promise<void>
}

export default function SellModal({ config, cycle, onClose, onSubmit }: SellModalProps) {
  const [sellFeeType, setSellFeeType] = useState<FeeType>('maker')
  const [sellTime, setSellTime] = useState(toLocalInputValue(new Date()))
  const [sellFillPrice, setSellFillPrice] = useState(() =>
    String(ceil2(targetSellPrice(config, cycle.buy_fill_price, cycle.buy_fee_type, 'maker'))),
  )
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const sellPrice = Number(sellFillPrice)
  const target = targetSellPrice(config, cycle.buy_fill_price, cycle.buy_fee_type, sellFeeType)
  const preview =
    sellPrice > 0
      ? previewSell(
          config,
          cycle.invest_amount,
          cycle.buy_fill_price,
          cycle.buy_fee_type,
          sellPrice,
          sellFeeType,
        )
      : null
  const meetsTarget = preview?.meetsTarget ?? false

  function handleFeeTypeChange(next: FeeType) {
    setSellFeeType(next)
    setSellFillPrice(
      String(ceil2(targetSellPrice(config, cycle.buy_fill_price, cycle.buy_fee_type, next))),
    )
  }

  function fillTargetPrice() {
    setSellFillPrice(String(ceil2(target)))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (!(sellPrice > 0)) {
      setError('卖出成交价必须大于 0')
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
        sell_fill_price: sellPrice,
        sell_fee_type: sellFeeType,
      })
    } catch (err) {
      setError(getErrorMessage(err, '保存失败'))
      setSubmitting(false)
    }
  }

  return (
    <Modal
      title="记录卖出"
      subtitle={`网格点 ${cycle.grid_price} U · 达标卖出后「本金 + 盈利」自动滚动为下一次投入`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="form">
        <div className="summary-grid">
          <div>
            <span>投入金额</span>
            <b>{fmtUsd(cycle.invest_amount)} U</b>
          </div>
          <div>
            <span>买入成交价</span>
            <b>{fmtPrice(cycle.buy_fill_price)} U</b>
          </div>
          <div>
            <span>买入时间</span>
            <b>{fmtDateTime(cycle.buy_time)}</b>
          </div>
          <div>
            <span>持有数量</span>
            <b>{cycle.buy_qty.toFixed(6)} ETH</b>
          </div>
          <div>
            <span>买入手续费</span>
            <b>
              {fmtUsd(cycle.buy_fee, 4)} U（{cycle.buy_fee_type === 'maker' ? '挂单' : '吃单'}）
            </b>
          </div>
          <div>
            <span>10% 目标卖价</span>
            <b title="按当前选择的手续费类型计算，净盈利恰好 10%">
              {fmtPrice(target)} U
            </b>
          </div>
        </div>

        <div className="form-grid">
          <label className="field">
            <span>卖出手续费类型</span>
            <select value={sellFeeType} onChange={(e) => handleFeeTypeChange(e.target.value as FeeType)}>
              <option value="maker">挂单 Maker（0.08%）</option>
              <option value="taker">吃单 Taker（0.10%）</option>
            </select>
          </label>

          <label className="field">
            <span>卖出时间</span>
            <input type="datetime-local" value={sellTime} onChange={(e) => setSellTime(e.target.value)} />
          </label>

          <label className="field field-full">
            <span className="field-label-row">
              <span>实际卖出成交价（USDT）</span>
              <button type="button" className="link-btn" onClick={fillTargetPrice}>
                填入 10% 目标价（{fmtPrice(ceil2(target))} U）
              </button>
            </span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={sellFillPrice}
              onChange={(e) => setSellFillPrice(e.target.value)}
              inputMode="decimal"
            />
          </label>
        </div>

        <div className="preview">
          <div className="preview-title">卖出收益测算（扣除双向手续费）</div>
          <div className="preview-row">
            <span>卖出成交额</span>
            <b>{fmtUsd(preview?.sellGross)} U</b>
          </div>
          <div className="preview-row">
            <span>卖出手续费（{sellFeeType === 'maker' ? '挂单 0.08%' : '吃单 0.10%'}）</span>
            <b>{fmtUsd(preview?.sellFee, 4)} U</b>
          </div>
          <div className="preview-row">
            <span>净回款 → 该点下一次投入金额</span>
            <b>{fmtUsd(preview?.sellNet)} U</b>
          </div>
          <div className="preview-row">
            <span>净收益</span>
            <b className={preview && preview.profit! >= 0 ? 'profit' : 'loss'}>
              {preview ? `${preview.profit! >= 0 ? '+' : ''}${fmtUsd(preview.profit)} U` : '—'}
            </b>
          </div>
          <div className="preview-row">
            <span>净收益率</span>
            <b className={meetsTarget ? 'profit' : 'loss'}>{fmtPct(preview?.profitRate)}</b>
          </div>
          <div className="preview-row">
            <span>10% 净盈利校验</span>
            <span className={`badge ${meetsTarget ? 'ok' : 'fail'}`}>
              {meetsTarget ? '达标 ≥10%' : '未达标'}
            </span>
          </div>
        </div>

        {preview && !meetsTarget ? (
          <p className="alert warn">
            当前净收益率为 {fmtPct(preview.profitRate)}，低于 10% 目标（需卖出价 ≥{' '}
            {fmtPrice(ceil2(target))} U）。仍可保存，但会标记为「未达标」。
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
