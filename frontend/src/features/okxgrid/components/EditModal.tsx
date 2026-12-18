import { useMemo, useState, type FormEvent } from 'react'
import Modal from './Modal'
import { getErrorMessage } from '../api'
import type {
  Cycle,
  CycleUpdatePayload,
  FeeType,
  GridConfig,
  GridPointState,
} from '../types'
import { previewSell } from '../calc'
import { fmtPct, fmtUsd, fromLocalInputValue, inputNumber, toLocalInputValue } from '../format'

interface EditModalProps {
  config: GridConfig
  cycle: Cycle
  points: GridPointState[]
  onClose: () => void
  onSubmit: (payload: CycleUpdatePayload) => Promise<void>
  onDelete?: () => void
}

export default function EditModal({
  config,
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
  const [buyFillPrice, setBuyFillPrice] = useState(inputNumber(cycle.buy_fill_price, 4))
  const [buyFeeType, setBuyFeeType] = useState<FeeType>(cycle.buy_fee_type)
  const [sellTime, setSellTime] = useState(cycle.sell_time ? toLocalInputValue(cycle.sell_time) : '')
  const [sellFillPrice, setSellFillPrice] = useState(
    cycle.sell_fill_price != null ? inputNumber(cycle.sell_fill_price, 4) : '',
  )
  const [sellFeeType, setSellFeeType] = useState<FeeType>(cycle.sell_fee_type ?? 'maker')
  const [note, setNote] = useState(cycle.note ?? '')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const invest = Number(investAmount)
  const fillPrice = Number(buyFillPrice)
  const hasSellTime = sellTime.trim() !== ''
  const hasSellPrice = sellFillPrice.trim() !== ''
  const hasSell = hasSellTime && hasSellPrice
  const sellPrice = Number(sellFillPrice)

  const preview =
    hasSell && invest > 0 && fillPrice > 0 && sellPrice > 0
      ? previewSell(config, invest, fillPrice, buyFeeType, sellPrice, sellFeeType)
      : null

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (!(invest > 0)) {
      setError('投入金额必须大于 0')
      return
    }
    if (!(fillPrice > 0)) {
      setError('买入成交价必须大于 0')
      return
    }
    if (!buyTime) {
      setError('请选择买入时间')
      return
    }
    if (hasSellTime !== hasSellPrice) {
      setError('卖出时间与卖出成交价必须同时填写或同时留空')
      return
    }
    if (hasSell) {
      if (new Date(sellTime).getTime() < new Date(buyTime).getTime()) {
        setError('卖出时间不能早于买入时间')
        return
      }
      if (!(sellPrice > 0)) {
        setError('卖出成交价必须大于 0')
        return
      }
    }

    setSubmitting(true)
    try {
      await onSubmit({
        grid_price: gridPrice,
        invest_amount: invest,
        buy_time: fromLocalInputValue(buyTime),
        buy_fill_price: fillPrice,
        buy_fee_type: buyFeeType,
        sell_time: hasSell ? fromLocalInputValue(sellTime) : null,
        sell_fill_price: hasSell ? sellPrice : null,
        sell_fee_type: hasSell ? sellFeeType : null,
        note: note.trim() ? note.trim() : null,
      })
    } catch (err) {
      setError(getErrorMessage(err, '保存失败'))
      setSubmitting(false)
    }
  }

  return (
    <Modal title="编辑交易记录" subtitle="所有记录字段随时可改；卖出时间与卖出成交价都留空即恢复为持仓中" onClose={onClose}>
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
            <span>投入金额（USDT）</span>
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

          <label className="field">
            <span>实际买入成交价（USDT）</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={buyFillPrice}
              onChange={(e) => setBuyFillPrice(e.target.value)}
              inputMode="decimal"
            />
          </label>

          <label className="field">
            <span>买入手续费类型</span>
            <select value={buyFeeType} onChange={(e) => setBuyFeeType(e.target.value as FeeType)}>
              <option value="maker">挂单 Maker（0.08%）</option>
              <option value="taker">吃单 Taker（0.10%）</option>
            </select>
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
            <span>实际卖出成交价（USDT）</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={sellFillPrice}
              onChange={(e) => setSellFillPrice(e.target.value)}
              inputMode="decimal"
            />
          </label>

          <label className="field">
            <span>卖出手续费类型</span>
            <select value={sellFeeType} onChange={(e) => setSellFeeType(e.target.value as FeeType)}>
              <option value="maker">挂单 Maker（0.08%）</option>
              <option value="taker">吃单 Taker（0.10%）</option>
            </select>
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
          {preview ? (
            <>
              <div className="preview-row">
                <span>手续费合计（买 + 卖）</span>
                <b>{fmtUsd(preview.buyFee + (preview.sellFee ?? 0), 4)} U</b>
              </div>
              <div className="preview-row">
                <span>净收益</span>
                <b className={preview.profit! >= 0 ? 'profit' : 'loss'}>
                  {preview.profit! >= 0 ? '+' : ''}
                  {fmtUsd(preview.profit)} U（{fmtPct(preview.profitRate)}）
                </b>
              </div>
              <div className="preview-row">
                <span>净回款 / 下一次投入金额</span>
                <b>{fmtUsd(preview.sellNet)} U</b>
              </div>
              <div className="preview-row">
                <span>10% 净盈利校验</span>
                <span className={`badge ${preview.meetsTarget ? 'ok' : 'fail'}`}>
                  {preview.meetsTarget ? '达标 ≥10%' : '未达标'}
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
