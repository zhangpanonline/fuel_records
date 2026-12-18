import { describe, expect, it } from 'vitest'
import { ceil2, GRID_SELL_PRICES, gridSellPrice, previewSell, targetSellPrice } from './calc'
import type { GridConfig } from './types'

const config: GridConfig = {
  min_price: 1200,
  max_price: 3000,
  step: 50,
  initial_invest_amount: 100,
  take_profit_rate: 0.1,
  maker_fee_rate: 0.0008,
  taker_fee_rate: 0.001,
  grid_point_count: 37,
}

describe('calc', () => {
  it('固定净 10% 卖出价表覆盖全部 37 个网格点且为个位向上取整', () => {
    expect(Object.keys(GRID_SELL_PRICES)).toHaveLength(37)
    expect(gridSellPrice(1200)).toBe(1323)
    expect(gridSellPrice(1500)).toBe(1653)
    expect(gridSellPrice(1700)).toBe(1874)
    expect(gridSellPrice(3000)).toBe(3306)
    for (const price of Object.keys(GRID_SELL_PRICES).map(Number)) {
      expect(Number.isInteger(gridSellPrice(price))).toBe(true)
    }
  })

  it('目标卖出价公式与后端一致', () => {
    const target = targetSellPrice(config, 1500, 'maker', 'maker')
    expect(target).toBeCloseTo((1500 * 1.1) / (0.9992 * 0.9992), 6)
    const takerTarget = targetSellPrice(config, 1500, 'maker', 'taker')
    expect(takerTarget).toBeGreaterThan(target)
  })

  it('按向上取整的目标价卖出，净盈利不低于 10%', () => {
    for (const sellFeeType of ['maker', 'taker'] as const) {
      const price = ceil2(targetSellPrice(config, 1500, 'maker', sellFeeType))
      const preview = previewSell(config, 100, 1500, 'maker', price, sellFeeType)
      expect(preview.meetsTarget).toBe(true)
      expect(preview.profitRate).toBeGreaterThanOrEqual(0.1)
      expect(preview.profit).toBeGreaterThanOrEqual(10)
    }
  })

  it('固定价格表卖出价（个位向上取整）视为达标', () => {
    const preview = previewSell(config, 100, 1500, 'maker', 1653, 'taker')
    expect(preview.meetsTarget).toBe(true)
  })

  it('低于目标价卖出时校验未达标', () => {
    const price = ceil2(targetSellPrice(config, 1500, 'maker', 'taker')) - 1
    const preview = previewSell(config, 100, 1500, 'maker', price, 'taker')
    expect(preview.meetsTarget).toBe(false)
    expect(preview.profitRate).toBeLessThan(0.1)
  })

  it('手续费计算：买入 100 U 挂单 0.08% 手续费为 0.08 U', () => {
    const preview = previewSell(config, 100, 1500, 'maker', 1652.65, 'maker')
    expect(preview.buyFee).toBeCloseTo(0.08, 8)
    expect(preview.buyQty).toBeCloseTo(99.92 / 1500, 8)
  })
})
