/** ETH 网格套利首页 — 手动交易记录（挂单点看板 / 展开看该点记录 / 买卖编辑弹窗）。 */
import { useEffect, useMemo, useState } from 'react'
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
import BuyModal from '../components/BuyModal'
import SellModal from '../components/SellModal'
import EditModal from '../components/EditModal'
import ManageModal from '../components/ManageModal'
import Modal from '../components/Modal'
import { fmtInteger, fmtUsd } from '../format'
import { gridSellPrice } from '../calc'
import '../okx-grid.css'

type ModalState =
  | { kind: 'manage' }
  | { kind: 'buy'; point?: GridPointState }
  | { kind: 'sell'; cycle: Cycle }
  | { kind: 'edit'; cycle: Cycle }
  | null

interface PriceAlert {
  key: string
  message: string
}

export default function OkxGridHome() {
  const queryClient = useQueryClient()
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
      setModal(null)
    } catch (err) {
      window.alert(getErrorMessage(err, '删除失败'))
    }
  }

  async function handleToggleActive(point: GridPointState) {
    try {
      await api.setPointActive(point.price, !point.is_active)
      await refresh()
    } catch (err) {
      window.alert(getErrorMessage(err, '更新挂单状态失败'))
    }
  }

  const config = gridQuery.data?.config
  const points = gridQuery.data?.points ?? []
  const cycles = cyclesQuery.data ?? []
  const ticker = tickerQuery.data
  const [dismissedAlerts, setDismissedAlerts] = useState<Set<string>>(() => new Set())

  // 绿灯=有挂单在途：空仓绿色到价视为限价买单可能成交，持仓绿色到目标卖价视为限价卖单可能成交
  const alerts = useMemo<PriceAlert[]>(() => {
    if (!ticker) return []
    const price = ticker.price
    const list: PriceAlert[] = []
    for (const point of points) {
      if (!point.is_active) continue
      const holding = point.holding_cycle
      if (holding) {
        const target = gridSellPrice(point.price)
        if (price >= target) {
          list.push({
            key: `sell:${point.price}:${holding.id}`,
            message: `${point.price} U 网格点的限价卖出委托可能已触发：当前 ETH ${fmtUsd(price)} U 已达到目标卖价 ${fmtInteger(target)} U，请前往 OKX 查看成交并记录卖出。`,
          })
        }
      } else if (price <= point.price) {
        list.push({
          key: `buy:${point.price}`,
          message: `${point.price} U 网格点的限价买入委托可能已触发：当前 ETH ${fmtUsd(price)} U 已跌至挂单价 ${fmtUsd(point.price)} U 及以下，请前往 OKX 查看成交并记录买入。`,
        })
      }
    }
    return list
  }, [points, ticker])

  // 提醒消失后（价格回到区间或已记录）清除已读标记，下次再触发时重新弹窗
  const alertSignature = alerts.map((alert) => alert.key).join('|')
  useEffect(() => {
    const activeKeys = new Set(alertSignature ? alertSignature.split('|') : [])
    setDismissedAlerts((prev) => {
      if (prev.size === 0) return prev
      const next = new Set([...prev].filter((key) => activeKeys.has(key)))
      return next.size === prev.size ? prev : next
    })
  }, [alertSignature])

  const visibleAlerts = alerts.filter((alert) => !dismissedAlerts.has(alert.key))

  function dismissAlerts() {
    setDismissedAlerts((prev) => {
      const next = new Set(prev)
      for (const alert of visibleAlerts) next.add(alert.key)
      return next
    })
  }

  const loading = gridQuery.isLoading || statsQuery.isLoading || cyclesQuery.isLoading
  const errorMessage =
    (gridQuery.error as Error | null) ??
    (statsQuery.error as Error | null) ??
    (cyclesQuery.error as Error | null)

  const tickerCenter = ticker ? (
    <span>
      {fmtUsd(ticker.price)}{' '}
      <span style={{ color: ticker.change_pct >= 0 ? 'var(--success)' : 'var(--danger)' }}>
        {ticker.change_pct >= 0 ? '+' : ''}
        {ticker.change_pct.toFixed(2)}%
      </span>
    </span>
  ) : (
    <span>—</span>
  )

  return (
    <div className="page okx-grid-page">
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
            <GridBoard
              points={points}
              cycles={cycles}
              onManage={() => setModal({ kind: 'manage' })}
              onToggleActive={(point) => void handleToggleActive(point)}
            />
          ) : null}

          {modal?.kind === 'manage' ? (
            <ManageModal
              points={points}
              cycles={cycles}
              onClose={() => setModal(null)}
              onBuy={(point) => setModal({ kind: 'buy', point })}
              onSell={(cycle) => setModal({ kind: 'sell', cycle })}
              onEdit={(cycle) => setModal({ kind: 'edit', cycle })}
            />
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
              onDelete={() => void handleDelete(modal.cycle)}
            />
          ) : null}

          {visibleAlerts.length > 0 ? (
            <Modal
              title="委托可能已触发"
              subtitle="绿色指示灯网格点已到触发价格，请前往 OKX 核对成交"
              onClose={dismissAlerts}
            >
              <div className="trigger-alerts">
                {visibleAlerts.map((alert) => (
                  <p key={alert.key} className="alert warn">
                    {alert.message}
                  </p>
                ))}
              </div>
              <div className="modal-actions">
                <button type="button" className="btn primary" onClick={dismissAlerts}>
                  我知道了
                </button>
              </div>
            </Modal>
          ) : null}
        </div>
      </div>
    </div>
  )
}
