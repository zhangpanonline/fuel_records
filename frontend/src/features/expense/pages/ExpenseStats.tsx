/**
 * 支出统计页 — 结论式布局：一句话结论 + 口径卡 + 分类排行 + 自适应粒度趋势。
 * 时间入口：预设周期按钮（与六卡同源）+ 可展开自定义日期；URL 带 period/start/end 可被六卡直接跳转。
 */
import { useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
} from 'recharts'
import AppHeader from '@/shared/ui/AppHeader'
import CategoryBreakdown from '../components/CategoryBreakdown'
import { useExpenseStats } from '../hooks'
import {
  fmtDate, summaryPeriodRange, previousRange, inferGroupBy, buildBreakdownTree,
  type SummaryPeriodKey, type DateRange,
} from '../expenseUtils'
import styles from './ExpenseStats.module.css'

const TODAY = fmtDate(new Date())

/** 自定义日期表单：由父级用 key={区间} 控制重挂载，区间变化时自动以新值初始化，无需 effect */
function CustomRangeForm({ range, onApply }: { range: DateRange; onApply: (start: string, end: string) => void }) {
  const [start, setStart] = useState(range.start)
  const [end, setEnd] = useState(range.end)
  function submit(e: FormEvent) {
    e.preventDefault()
    if (start && end && start <= end) onApply(start, end)
  }
  return (
    <form className={styles.dateRow} onSubmit={submit}>
      <input type="date" value={start} max={end || TODAY} onChange={(e) => setStart(e.target.value)} required />
      <span>至</span>
      <input type="date" value={end} min={start} max={TODAY} onChange={(e) => setEnd(e.target.value)} required />
      <button type="submit" className={styles.apply}>应用</button>
    </form>
  )
}

/** 预设周期：与六卡完全同源，保证「点哪张卡进来看的就是哪段」。
 *  分两组展示——自然周期（日历边界）与滚动周期（到今天的回溯区间）口径不同，分开标注更好懂。 */
const NATURE_PRESETS: { key: SummaryPeriodKey; label: string }[] = [
  { key: 'current_year', label: '当年' },
  { key: 'current_month', label: '当月' },
  { key: 'current_week', label: '当周' },
]
const ROLLING_PRESETS: { key: SummaryPeriodKey; label: string }[] = [
  { key: 'recent_year', label: '近一年' },
  { key: 'recent_month', label: '近一月' },
  { key: 'recent_week', label: '近一周' },
]
const PRESETS = [...NATURE_PRESETS, ...ROLLING_PRESETS]
const DEFAULT_PRESET: SummaryPeriodKey = 'current_month'
const GRANULARITY_LABEL = { day: '每日', week: '每周', month: '每月' } as const

/** 从 URL 参数解析区间：period 优先，其次 start/end，最后回退默认预设 */
function resolveRange(params: URLSearchParams): { range: DateRange; preset: SummaryPeriodKey | '' } {
  const period = params.get('period') as SummaryPeriodKey | null
  if (period && PRESETS.some((p) => p.key === period)) {
    return { range: summaryPeriodRange(period, new Date(TODAY)), preset: period }
  }
  const start = params.get('start')
  const end = params.get('end')
  if (start && end && start <= end) return { range: { start, end }, preset: '' }
  return { range: summaryPeriodRange(DEFAULT_PRESET, new Date(TODAY)), preset: DEFAULT_PRESET }
}

export default function ExpenseStats() {
  const [searchParams, setSearchParams] = useSearchParams()
  const resolved = useMemo(() => resolveRange(searchParams), [searchParams])
  const { range, preset } = resolved

  const prev = useMemo(() => previousRange(range), [range])
  const granularity = inferGroupBy(range)

  const summaryQ = useExpenseStats(range.start, range.end, 'none')
  const prevQ = useExpenseStats(prev.start, prev.end, 'none')
  const trendQ = useExpenseStats(range.start, range.end, granularity)
  const summary = summaryQ.data
  const prevTotal = prevQ.data?.total_amount ?? 0
  const loading = summaryQ.isPending || prevQ.isPending || trendQ.isPending
  const error = summaryQ.error || trendQ.error

  // 分类占比树：从叶子路径聚合出一级→二级→三级，支持就地展开看子分类
  const tree = useMemo(
    () => buildBreakdownTree(summary?.category_breakdown ?? [], summary?.total_amount ?? 0),
    [summary?.category_breakdown, summary?.total_amount],
  )

  const trendData = useMemo(
    () => (trendQ.data?.items ?? []).map((item) => ({
      period: granularity === 'month' ? item.period.slice(2) : item.period.slice(5),
      total: Math.round(item.total * 100) / 100,
    })),
    [trendQ.data, granularity],
  )

  // 筛选类 URL 变更用 replace：不往历史栈压记录，否则返回键会退回「上一次周期」而不是上一页
  function selectPreset(key: SummaryPeriodKey) {
    setSearchParams({ period: key }, { replace: true })
  }

  function applyCustom(start: string, end: string) {
    setSearchParams({ start, end }, { replace: true })
  }

  function renderPreset(p: { key: SummaryPeriodKey; label: string }) {
    return (
      <button
        key={p.key}
        className={preset === p.key ? styles.periodActive : ''}
        onClick={() => selectPreset(p.key)}
      >
        {p.label}
      </button>
    )
  }

  const total = summary?.total_amount ?? 0
  const diff = total - prevTotal
  const top = tree[0]

  return (
    <div className="page">
      <AppHeader title="支出统计" />
      <main className={styles.body}>
        <div className={styles.periodGroups}>
          <div className={styles.periodGroup}>
            <span className={styles.groupLabel}>自然周期</span>
            <div className={styles.periodRow}>{NATURE_PRESETS.map(renderPreset)}</div>
          </div>
          <div className={styles.periodGroup}>
            <span className={styles.groupLabel}>滚动周期</span>
            <div className={styles.periodRow}>{ROLLING_PRESETS.map(renderPreset)}</div>
          </div>
        </div>

        <div className={styles.customRange}>
          <span className={styles.groupLabel}>自定义区间</span>
          <CustomRangeForm
            key={`${range.start}~${range.end}`}
            range={range}
            onApply={applyCustom}
          />
        </div>

        {loading && <p className={styles.hint}>加载中…</p>}
        {error && <p className={styles.hintError}>加载统计失败</p>}

        {summary && (
          <>
            <div className={styles.conclusion}>
              <span>
                {range.start} ~ {range.end} 共支出 <strong>¥{total.toFixed(2)}</strong>
                {prevTotal > 0 && (
                  <span className={diff >= 0 ? styles.up : styles.down}>
                    ，较上期{diff >= 0 ? '多' : '少'} ¥{Math.abs(diff).toFixed(2)}
                  </span>
                )}
              </span>
              {top && <span className={styles.conclusionSub}>花得最多：{top.name} ¥{top.amount.toFixed(2)}（{top.percent}%）</span>}
            </div>

            <div className={styles.cards}>
              <div className={styles.card}>
                <span className={styles.cardValue}>¥{total.toFixed(0)}</span>
                <span className={styles.cardLabel}>总支出</span>
                <span className={styles.cardNote}>所选区间合计</span>
              </div>
              <div className={styles.card}>
                <span className={styles.cardValue}>{summary.record_count ?? 0}</span>
                <span className={styles.cardLabel}>笔数</span>
                <span className={styles.cardNote}>区间内记录数</span>
              </div>
              <div className={styles.card}>
                <span className={styles.cardValue}>¥{(summary.avg_daily ?? 0).toFixed(0)}</span>
                <span className={styles.cardLabel}>日均</span>
                <span className={styles.cardNote}>总支出 ÷ 记账天数</span>
              </div>
            </div>

            <section className={styles.chartCard}>
              <h3>钱花在哪</h3>
              <CategoryBreakdown nodes={tree} total={total} />
            </section>

            <section className={styles.chartCard}>
              <h3>{GRANULARITY_LABEL[granularity]}支出趋势</h3>
              {trendData.length > 0 ? (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={trendData} margin={{ top: 8, right: 8, bottom: 4, left: -12 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                    <XAxis dataKey="period" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} width={44} />
                    <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} formatter={(v) => `¥${Number(v).toFixed(2)}`} />
                    <Bar dataKey="total" fill="var(--accent)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : <p className={styles.hint}>所选时间段暂无数据</p>}
            </section>
          </>
        )}
      </main>
    </div>
  )
}
