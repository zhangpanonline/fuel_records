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

/** 固定净 10% 卖出价表：买入价（网格挂单价）→ 卖出价，向上取整到个位（不保留小数）写死。 */
export const GRID_SELL_PRICES: Readonly<Record<number, number>> = {
  1200: 1323,
  1250: 1378,
  1300: 1433,
  1350: 1488,
  1400: 1543,
  1450: 1598,
  1500: 1653,
  1550: 1709,
  1600: 1764,
  1650: 1819,
  1700: 1874,
  1750: 1929,
  1800: 1984,
  1850: 2039,
  1900: 2094,
  1950: 2149,
  2000: 2204,
  2050: 2260,
  2100: 2315,
  2150: 2370,
  2200: 2425,
  2250: 2480,
  2300: 2535,
  2350: 2590,
  2400: 2645,
  2450: 2700,
  2500: 2755,
  2550: 2811,
  2600: 2866,
  2650: 2921,
  2700: 2976,
  2750: 3031,
  2800: 3086,
  2850: 3141,
  2900: 3196,
  2950: 3251,
  3000: 3306,
}

/** 按固定表取净 10% 卖出价；表外的价格兜底按公式向上取整到个位。 */
export function gridSellPrice(gridPrice: number): number {
  return GRID_SELL_PRICES[gridPrice] ?? Math.ceil((gridPrice * 1.1) / (0.9992 * 0.999))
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
