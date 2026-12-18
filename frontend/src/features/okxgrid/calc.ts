import type { FeeType, GridConfig } from './types'

/** 与后端一致的计算口径：仅用于表单实时预览，最终结果以后端返回为准。 */

export function feeRate(config: GridConfig, type: FeeType): number {
  return type === 'maker' ? config.maker_fee_rate : config.taker_fee_rate
}

/** 净盈利达到目标（默认 10%）所需的最低卖出价。 */
export function targetSellPrice(
  config: GridConfig,
  buyPrice: number,
  buyFeeType: FeeType,
  sellFeeType: FeeType,
): number {
  const buyRate = feeRate(config, buyFeeType)
  const sellRate = feeRate(config, sellFeeType)
  return (buyPrice * (1 + config.take_profit_rate)) / ((1 - buyRate) * (1 - sellRate))
}

/** 向上取到 2 位小数，保证按此价格卖出时净盈利不低于 10%。 */
export function ceil2(value: number): number {
  return Math.ceil(value * 100 - 1e-9) / 100
}

export interface TradePreview {
  buyFee: number
  buyQty: number
  sellGross?: number
  sellFee?: number
  sellNet?: number
  profit?: number
  profitRate?: number
  meetsTarget?: boolean
}

export function previewBuy(
  config: GridConfig,
  investAmount: number,
  buyPrice: number,
  buyFeeType: FeeType,
): TradePreview {
  const rate = feeRate(config, buyFeeType)
  const buyFee = investAmount * rate
  const buyQty = buyPrice > 0 ? (investAmount - buyFee) / buyPrice : 0
  return { buyFee, buyQty }
}

export function previewSell(
  config: GridConfig,
  investAmount: number,
  buyPrice: number,
  buyFeeType: FeeType,
  sellPrice: number,
  sellFeeType: FeeType,
): TradePreview {
  const base = previewBuy(config, investAmount, buyPrice, buyFeeType)
  const sellRate = feeRate(config, sellFeeType)
  const sellGross = base.buyQty * sellPrice
  const sellFee = sellGross * sellRate
  const sellNet = sellGross - sellFee
  const profit = sellNet - investAmount
  const profitRate = investAmount > 0 ? profit / investAmount : 0
  return {
    ...base,
    sellGross,
    sellFee,
    sellNet,
    profit,
    profitRate,
    meetsTarget: profitRate >= config.take_profit_rate - 1e-9,
  }
}
