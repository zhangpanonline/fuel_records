/**
 * 油耗统计页 — 时段选择 + 概览卡片 + 双轴趋势图 + 月度明细。
 * 数据走 Query hooks（summary / timeline / monthly 并行），日期范围进 queryKey 自动重取。
 */
import { useMemo, useState } from 'react'
import AppHeader from '@/shared/ui/AppHeader'
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend,
} from 'recharts'
import { useVehicles, useSummary, useTimeline, useMonthly } from '../hooks'
import {
  autoGroupBy, daysAgo, fillGaps, fmtDate, GROUP_LABELS, PERIODS,
  periodLabel,
} from '../statsUtils'
import styles from './FuelStats.module.css'

// 模块加载时算一次，避免在 render 期间调用 new Date()（React Compiler purity 规则）
const TODAY = fmtDate(new Date())
const DEFAULT_START = daysAgo(30)

export default function FuelStats() {
  const vehicles = useVehicles().data ?? []
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [start, setStart] = useState(DEFAULT_START)
  const [end, setEnd] = useState(TODAY)
  const [activePeriod, setActivePeriod] = useState<string>('month')

  // 默认选第一辆车
  const vehicleId = selectedId ?? vehicles[0]?.id ?? null
  const groupBy = useMemo(() => autoGroupBy(start, end), [start, end])
  const range = useMemo(() => ({ start, end }), [start, end])

  const summaryQ = useSummary(vehicleId, range)
  const timelineQ = useTimeline(vehicleId, groupBy, range)
  const monthlyQ = useMonthly(vehicleId, range)
  const summary = summaryQ.data
  const loading = summaryQ.isPending || timelineQ.isPending || monthlyQ.isPending
  const error = summaryQ.error || timelineQ.error || monthlyQ.error

  function selectPeriod(days: number, key: string) {
    const today = fmtDate(new Date()) // 事件处理器内调用，不是 render 期间
    setStart(daysAgo(days))
    setEnd(today)
    setActivePeriod(key)
  }

  const chartData = useMemo(() => {
    if (!timelineQ.data) return []
    return fillGaps(timelineQ.data.items, groupBy, start, end).map((item) => ({
      label: periodLabel(item.period, groupBy),
      平均油耗: item.avg_consumption ?? undefined,
      总花费: item.total_cost,
    }))
  }, [timelineQ.data, groupBy, start, end])

  return (
    <div className="page">
      <AppHeader title="油耗统计" />
      <main className={styles.body}>
        {/* 车辆 + 时段 */}
        <div className={styles.controls}>
          {vehicles.length > 0 && (
            <select
              className={styles.select}
              value={vehicleId ?? ''}
              onChange={(e) => setSelectedId(Number(e.target.value))}
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}{v.plate ? `（${v.plate}）` : ''}
                </option>
              ))}
            </select>
          )}
          <div className={styles.periods}>
            {PERIODS.map((p) => (
              <button
                key={p.key}
                className={activePeriod === p.key ? styles.periodActive : ''}
                onClick={() => selectPeriod(p.days, p.key)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.dateRow}>
          <input type="date" value={start} max={end} onChange={(e) => { setStart(e.target.value); setActivePeriod('') }} />
          <span>至</span>
          <input type="date" value={end} min={start} max={TODAY} onChange={(e) => { setEnd(e.target.value); setActivePeriod('') }} />
        </div>

        {loading && <p className={styles.hint}>加载中…</p>}
        {error && <p className={styles.hintError}>加载统计失败</p>}

        {summary && (
          <>
            <div className={styles.cards}>
              <div className={styles.card}>
                <span className={styles.cardValue}>{summary.total_mileage.toFixed(0)}</span>
                <span className={styles.cardLabel}>行驶里程 km</span>
              </div>
              <div className={styles.card}>
                <span className={styles.cardValue}>{summary.avg_consumption != null ? summary.avg_consumption.toFixed(2) : '—'}</span>
                <span className={styles.cardLabel}>平均油耗 L/100km</span>
              </div>
              <div className={styles.card}>
                <span className={styles.cardValue}>¥{summary.total_fuel_cost.toFixed(0)}</span>
                <span className={styles.cardLabel}>总花费</span>
              </div>
              <div className={styles.card}>
                <span className={styles.cardValue}>{summary.total_fuel_volume.toFixed(1)}</span>
                <span className={styles.cardLabel}>加油量 L</span>
              </div>
            </div>

            {/* 双轴趋势图：左轴油耗、右轴花费 */}
            <section className={styles.chartCard}>
              <h3>{GROUP_LABELS[groupBy]}</h3>
              <div className={styles.axisHint}>
                <span>油耗 L/100km</span><span>花费 ¥</span>
              </div>
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={chartData} margin={{ top: 8, right: 8, bottom: 4, left: -12 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} interval="preserveStartEnd" />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} width={40} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} width={44} />
                    <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line yAxisId="left" type="monotone" dataKey="平均油耗" stroke="var(--accent)" strokeWidth={2} dot={false} connectNulls />
                    <Line yAxisId="right" type="monotone" dataKey="总花费" stroke="var(--success)" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <p className={styles.hint}>所选时间段暂无数据</p>
              )}
            </section>

            {/* 月度明细 */}
            {monthlyQ.data && monthlyQ.data.months.length > 0 && (
              <section className={styles.chartCard}>
                <h3>月度明细</h3>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr><th>月份</th><th>次数</th><th>油量 L</th><th>花费 ¥</th><th>油耗</th></tr>
                    </thead>
                    <tbody>
                      {monthlyQ.data.months.map((m) => (
                        <tr key={m.period}>
                          <td>{m.period}</td>
                          <td>{m.count}</td>
                          <td>{m.total_volume.toFixed(2)}</td>
                          <td>{m.total_cost.toFixed(2)}</td>
                          <td>{m.avg_consumption != null ? m.avg_consumption.toFixed(2) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  )
}
