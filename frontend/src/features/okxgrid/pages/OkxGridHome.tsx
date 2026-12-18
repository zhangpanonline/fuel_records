/** ETH 网格套利首页 — 手动交易记录（挂单点看板 / 交易记录 / 买卖编辑弹窗）。 */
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
import { fmtUsd } from '../format'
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
  // 行情每秒轮询：组件卸载（离开本页）时 TanStack Query 自动停止定时器
  const tickerQuery = useQuery({
    queryKey: ['okxgrid', 'ticker'],
    queryFn: api.ticker,
    refetchInterval: 1000,
    staleTime: 0,
    retry: 0,
  })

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
  const ticker = tickerQuery.data
  const loading = gridQuery.isLoading || statsQuery.isLoading || cyclesQuery.isLoading
  const errorMessage =
    (gridQuery.error as Error | null) ??
    (statsQuery.error as Error | null) ??
    (cyclesQuery.error as Error | null)

  const tickerCenter = ticker ? (
    <span>
      ETH {fmtUsd(ticker.price)}{' '}
      <span style={{ color: ticker.change_pct >= 0 ? 'var(--success)' : 'var(--danger)' }}>
        {ticker.change_pct >= 0 ? '+' : ''}
        {ticker.change_pct.toFixed(2)}%
      </span>
    </span>
  ) : (
    <span>ETH —</span>
  )

  return (
    <div className="page">
      <AppHeader title="ETH" center={tickerCenter} />
      <div className="okx-grid">
        <div className="app">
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
              </div>

              {tab === 'grid' ? (
                <GridBoard
                  points={points}
                  onBuy={(point) => setModal({ kind: 'buy', point })}
                  onSell={(cycle) => setModal({ kind: 'sell', cycle })}
                  onEdit={(cycle) => setModal({ kind: 'edit', cycle })}
                />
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
