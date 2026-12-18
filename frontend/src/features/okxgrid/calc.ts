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

/** 固定净 10% 卖出价表：买入价（网格挂单价）→ 卖出价，按挂单买 0.08% + 吃单卖 0.10% 计算后四舍五入写死。 */
export const GRID_SELL_PRICES: Readonly<Record<number, number>> = {
  1200: 1322.38,
  1250: 1377.48,
  1300: 1432.58,
  1350: 1487.68,
  1400: 1542.78,
  1450: 1597.87,
  1500: 1652.97,
  1550: 1708.07,
  1600: 1763.17,
  1650: 1818.27,
  1700: 1873.37,
  1750: 1928.47,
  1800: 1983.57,
  1850: 2038.67,
  1900: 2093.77,
  1950: 2148.87,
  2000: 2203.97,
  2050: 2259.06,
  2100: 2314.16,
  2150: 2369.26,
  2200: 2424.36,
  2250: 2479.46,
  2300: 2534.56,
  2350: 2589.66,
  2400: 2644.76,
  2450: 2699.86,
  2500: 2754.96,
  2550: 2810.06,
  2600: 2865.15,
  2650: 2920.25,
  2700: 2975.35,
  2750: 3030.45,
  2800: 3085.55,
  2850: 3140.65,
  2900: 3195.75,
  2950: 3250.85,
  3000: 3305.95,
}

/** 按固定表取净 10% 卖出价；表外的价格兜底按 1:1.1 取两位小数。 */
export function gridSellPrice(gridPrice: number): number {
  return GRID_SELL_PRICES[gridPrice] ?? Math.round(gridPrice * 110) / 100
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
    meetsTarget: profitRate >= config.take_profit_rate - 1e-5,
  }
}
