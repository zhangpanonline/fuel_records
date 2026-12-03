/** 记录列表 + 统计摘要 — 用 useRecords/useSummary/useTimeline，增删改走 mutation 自动失效。 */
import { useState } from 'react'
import Icon from '@/shared/ui/Icon'
import { useRecords, useSummary, useTimeline, useDeleteRecord } from '../hooks'
import type { FuelRecord } from '../types'
import styles from './RecordList.module.css'

interface Props {
  vehicleId: number
  onEdit: (record: FuelRecord) => void
}

type GroupBy = 'day' | 'week' | 'month'

export default function RecordList({ vehicleId, onEdit }: Props) {
  const [groupBy, setGroupBy] = useState<GroupBy>('month')
  const recordsQuery = useRecords({ vehicleId })
  const summaryQuery = useSummary(vehicleId)
  const timelineQuery = useTimeline(vehicleId, groupBy)
  const deleteRecord = useDeleteRecord()

  const records = recordsQuery.data?.pages.flatMap((p) => p.records) ?? []
  const summary = summaryQuery.data

  function handleDelete(id: number) {
    if (!window.confirm('确定删除这条加油记录吗？')) return
    deleteRecord.mutate(id)
  }

  return (
    <section className={styles.section}>
      {/* 统计摘要 */}
      <div className={styles.summary}>
        <div className={styles.summaryItem}>
          <span className={styles.summaryValue}>{summary?.record_count ?? '—'}</span>
          <span className={styles.summaryLabel}>记录数</span>
        </div>
        <div className={styles.summaryItem}>
          <span className={styles.summaryValue}>{summary?.avg_consumption ? summary.avg_consumption.toFixed(1) : '—'}</span>
          <span className={styles.summaryLabel}>平均油耗 L/100km</span>
        </div>
        <div className={styles.summaryItem}>
          <span className={styles.summaryValue}>¥{summary?.total_fuel_cost?.toFixed(0) ?? '—'}</span>
          <span className={styles.summaryLabel}>累计花费</span>
        </div>
      </div>

      {/* 时间线（按周/月聚合） */}
      <div className={styles.timelineToggle}>
        {(['week', 'month'] as GroupBy[]).map((g) => (
          <button
            key={g}
            className={groupBy === g ? styles.toggleActive : ''}
            onClick={() => setGroupBy(g)}
          >
            {g === 'week' ? '按周' : '按月'}
          </button>
        ))}
      </div>
      {timelineQuery.data && timelineQuery.data.items.length > 0 && (
        <div className={styles.timeline}>
          {timelineQuery.data.items.slice(-6).map((item) => (
            <div key={item.period} className={styles.timelineItem}>
              <span>{item.period}</span>
              <span>{item.total_volume.toFixed(1)} L · ¥{item.total_cost.toFixed(0)}</span>
            </div>
          ))}
        </div>
      )}

      {/* 记录列表 */}
      <h3 className={styles.listTitle}>加油记录</h3>
      {recordsQuery.isPending && <p className={styles.hint}>加载中…</p>}
      {recordsQuery.data && records.length === 0 && <p className={styles.hint}>还没有记录，添加第一条吧</p>}
      {records.length > 0 && (
        <ul className={styles.list}>
          {records.map((r) => (
            <li key={r.id} className={styles.item}>
              <div className={styles.itemMain}>
                <span className={styles.mileage}>{r.mileage.toFixed(1)} km</span>
                <span className={styles.volume}>{r.fuel_volume.toFixed(2)} L</span>
                <span className={styles.cost}>¥{r.fuel_cost.toFixed(2)}</span>
                <button className={styles.action} onClick={() => onEdit(r)} aria-label={`编辑记录 ${r.id}`} title="编辑">
                  <Icon name="edit" size={16} />
                </button>
                <button className={`${styles.action} ${styles.actionDanger}`} onClick={() => handleDelete(r.id)} aria-label={`删除记录 ${r.id}`} title="删除">
                  ×
                </button>
              </div>
              <div className={styles.itemDetail}>
                <span>{r.record_date.slice(0, 16).replace('T', ' ')}</span>
                {r.unit_price != null && <span>油价 ¥{r.unit_price.toFixed(2)}/L</span>}
                {r.fuel_consumption != null && <span>油耗 {r.fuel_consumption.toFixed(1)} L/100km</span>}
                {r.note && <span className={styles.note}>{r.note}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {recordsQuery.hasNextPage && (
        <button
          className={styles.loadMore}
          onClick={() => recordsQuery.fetchNextPage()}
          disabled={recordsQuery.isFetchingNextPage}
        >
          {recordsQuery.isFetchingNextPage ? '加载中…' : '加载更多'}
        </button>
      )}
    </section>
  )
}
