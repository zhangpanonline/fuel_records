/** 网格套利首页 — 手动交易记录（挂单点看板 / 交易记录 / 买卖编辑弹窗）。 */
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import AppHeader from '@/shared/ui/AppHeader'
import { api, getErrorMessage } from '../api'
import type {
  Cycle,
  CyclePayload,
  CycleUpdatePayload,
  GridPointState,
  SellPayload,
} from '../types'
import StatCards from '../components/StatCards'
import GridBoard from '../components/GridBoard'
import RecordsTable from '../components/RecordsTable'
import BuyModal from '../components/BuyModal'
import SellModal from '../components/SellModal'
import EditModal from '../components/EditModal'
import { fmtPct } from '../format'
import '../okx-grid.css'

type ModalState =
  | { kind: 'buy'; point?: GridPointState }
  | { kind: 'sell'; cycle: Cycle }
  | { kind: 'edit'; cycle: Cycle }
  | null

type Tab = 'grid' | 'records'

export default function OkxGridHome() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<Tab>('grid')
  const [modal, setModal] = useState<ModalState>(null)

  const gridQuery = useQuery({ queryKey: ['okxgrid', 'grid'], queryFn: api.grid })
  const statsQuery = useQuery({ queryKey: ['okxgrid', 'stats'], queryFn: api.stats })
  const cyclesQuery = useQuery({ queryKey: ['okxgrid', 'cycles'], queryFn: api.cycles })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['okxgrid'] })

  async function handleCreate(payload: CyclePayload) {
    await api.createCycle(payload)
    await refresh()
    setModal(null)
  }

  async function handleSell(id: number, payload: SellPayload) {
    await api.sellCycle(id, payload)
    await refresh()
    setModal(null)
  }

  async function handleEdit(id: number, payload: CycleUpdatePayload) {
    await api.updateCycle(id, payload)
    await refresh()
    setModal(null)
  }

  async function handleDelete(cycle: Cycle) {
    const ok = window.confirm(
      `确认删除 ${cycle.grid_price} U 网格点的这条交易记录？删除后不可恢复。`,
    )
    if (!ok) return
    try {
      await api.deleteCycle(cycle.id)
      await refresh()
    } catch (err) {
      window.alert(getErrorMessage(err, '删除失败'))
    }
  }

  const config = gridQuery.data?.config
  const points = gridQuery.data?.points ?? []
  const cycles = cyclesQuery.data ?? []
  const loading = gridQuery.isLoading || statsQuery.isLoading || cyclesQuery.isLoading
  const errorMessage =
    (gridQuery.error as Error | null) ??
    (statsQuery.error as Error | null) ??
    (cyclesQuery.error as Error | null)

  return (
    <div className="page">
      <AppHeader title="网格" />
      <div className="okx-grid">
        <div className="app">
          <header className="topbar">
            <div>
              <h1>OKX ETH 现货网格 · 手动交易记录</h1>
              <p className="subtitle">
                手动在 OKX APP 执行套利，在这里记录全流程数据、自动核算手续费与 10% 净盈利校验
              </p>
            </div>
            {config ? (
              <div className="chips">
                <span className="chip">
                  价格区间 {config.min_price}–{config.max_price} U
                </span>
                <span className="chip">步长 {config.step} U</span>
                <span className="chip">初始投入 {config.initial_invest_amount} U</span>
                <span className="chip">净盈利 {fmtPct(config.take_profit_rate, 0)} 卖出</span>
                <span className="chip">
                  挂单 {fmtPct(config.maker_fee_rate)} / 吃单 {fmtPct(config.taker_fee_rate)}
                </span>
              </div>
            ) : null}
          </header>

          {statsQuery.data ? <StatCards stats={statsQuery.data} /> : null}

          {loading ? <div className="card state-box">正在加载数据…</div> : null}

          {!loading && errorMessage ? (
            <div className="card state-box error-box">
              <p>加载失败：{getErrorMessage(errorMessage)}</p>
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => void queryClient.invalidateQueries({ queryKey: ['okxgrid'] })}
              >
                重试
              </button>
            </div>
          ) : null}

          {!loading && !errorMessage && config ? (
            <>
              <div className="tabs-bar">
                <button
                  type="button"
                  className={`tab ${tab === 'grid' ? 'active' : ''}`}
                  onClick={() => setTab('grid')}
                >
                  网格挂单点 <span className="tab-count">{points.length}</span>
                </button>
                <button
                  type="button"
                  className={`tab ${tab === 'records' ? 'active' : ''}`}
                  onClick={() => setTab('records')}
                >
                  交易记录 <span className="tab-count">{cycles.length}</span>
                </button>
                <span className="tabs-spacer" />
                <button type="button" className="btn primary" onClick={() => setModal({ kind: 'buy' })}>
                  ＋ 记录买入
                </button>
              </div>

              {tab === 'grid' ? (
                <>
                  <p className="board-hint">
                    挂单点按价格从高到低排列；同一网格点同时只允许一笔持仓。卖出后「本金 + 全部盈利」自动滚动为该点下一次投入金额。
                  </p>
                  <GridBoard
                    points={points}
                    onBuy={(point) => setModal({ kind: 'buy', point })}
                    onSell={(cycle) => setModal({ kind: 'sell', cycle })}
                    onEdit={(cycle) => setModal({ kind: 'edit', cycle })}
                  />
                </>
              ) : (
                <RecordsTable
                  cycles={cycles}
                  onEdit={(cycle) => setModal({ kind: 'edit', cycle })}
                  onSell={(cycle) => setModal({ kind: 'sell', cycle })}
                  onDelete={(cycle) => void handleDelete(cycle)}
                />
              )}
            </>
          ) : null}

          {modal?.kind === 'buy' && config ? (
            <BuyModal
              config={config}
              points={points}
              presetPoint={modal.point}
              onClose={() => setModal(null)}
              onSubmit={handleCreate}
            />
          ) : null}

          {modal?.kind === 'sell' && config ? (
            <SellModal
              config={config}
              cycle={modal.cycle}
              onClose={() => setModal(null)}
              onSubmit={(payload) => handleSell(modal.cycle.id, payload)}
            />
          ) : null}

          {modal?.kind === 'edit' && config ? (
            <EditModal
              config={config}
              cycle={modal.cycle}
              points={points}
              onClose={() => setModal(null)}
              onSubmit={(payload) => handleEdit(modal.cycle.id, payload)}
            />
          ) : null}
        </div>
      </div>
    </div>
  )
}
