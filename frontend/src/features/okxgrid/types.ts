export type FeeType = 'maker' | 'taker'

export interface GridConfig {
  min_price: number
  max_price: number
  step: number
  initial_invest_amount: number
  take_profit_rate: number
  maker_fee_rate: number
  taker_fee_rate: number
  grid_point_count: number
}

export interface Cycle {
  id: number
  grid_price: number
  invest_amount: number
  buy_time: string
  buy_fill_price: number
  buy_fee_type: FeeType
  sell_time: string | null
  sell_fill_price: number | null
  sell_fee_type: FeeType | null
  note: string | null
  status: 'holding' | 'closed'
  buy_fee_rate: number
  buy_fee: number
  buy_qty: number
  sell_fee_rate: number | null
  sell_gross: number | null
  sell_fee: number | null
  sell_net: number | null
  profit: number | null
  profit_rate: number | null
  meets_target: boolean | null
  target_sell_price: number
  target_sell_price_maker: number
  target_sell_price_taker: number
  cycle_duration_seconds: number | null
  created_at: string
  updated_at: string
}

export interface GridPointState {
  price: number
  status: 'holding' | 'idle'
  is_active: boolean
  cycle_count: number
  next_invest_amount: number
  total_profit: number
  holding_cycle: Cycle | null
}

export interface GridResponse {
  config: GridConfig
  points: GridPointState[]
}

export interface Stats {
  total_profit: number
  total_fees: number
  total_buy_count: number
  total_sell_count: number
  total_trade_count: number
  total_cycle_count: number
  holding_count: number
  holding_invest_amount: number
  closed_invest_amount: number
  avg_profit_rate: number | null
  active_point_count: number
  grid_point_count: number
}

export interface CyclePayload {
  grid_price: number
  invest_amount: number
  buy_time: string
  buy_fill_price: number
  buy_fee_type: FeeType
  sell_time?: string | null
  sell_fill_price?: number | null
  sell_fee_type?: FeeType | null
  note?: string | null
}

export interface SellPayload {
  sell_time: string
  sell_fill_price: number
  sell_fee_type: FeeType
}

export type CycleUpdatePayload = Partial<CyclePayload>

export interface Ticker {
  price: number
  change_pct: number
}
