/** 记账列表 — 按日期分组 + 每日合计 + 编辑/删除，走 Query hooks。 */
import Icon from '@/shared/ui/Icon'
import { decrementCategoryCount } from '../categoryMemory'
import { timePartOf } from '../expenseUtils'
import { useExpenses, useDeleteExpense } from '../hooks'
import type { Expense, ExpenseFilters } from '../types'
import styles from './ExpenseList.module.css'

interface Props {
  filters: ExpenseFilters
  onEdit: (e: Expense) => void
}

export default function ExpenseList({ filters, onEdit }: Props) {
  const query = useExpenses(filters)
  const deleteExpense = useDeleteExpense()
  const items = query.data?.pages.flatMap((p) => p.items) ?? []

  // 按日期分组（列表已按日期倒序）
  const groups: { date: string; items: Expense[]; total: number }[] = []
  for (const e of items) {
    const date = e.expense_date.slice(0, 10)
    let last = groups[groups.length - 1]
    if (!last || last.date !== date) {
      last = { date, items: [], total: 0 }
      groups.push(last)
    }
    last.items.push(e)
    last.total += e.amount
  }

  function handleDelete(e: Expense) {
    if (!window.confirm('确定删除这笔记录吗？')) return
    decrementCategoryCount({ l1: e.category_l1, l2: e.category_l2, l3: e.category_l3 })
    deleteExpense.mutate(e.id)
  }

  return (
    <section className={styles.section}>
      <h3 className={styles.title}>记账明细</h3>
      {query.isPending && <p className={styles.hint}>加载中…</p>}
      {query.data && items.length === 0 && <p className={styles.hint}>还没有记录，记下第一笔吧</p>}

      {groups.map((group) => (
        <div key={group.date} className={styles.group}>
          <div className={styles.groupHead}>
            <span>{group.date}</span>
            <span>¥{group.total.toFixed(2)}</span>
          </div>
          {group.items.map((e) => (
            <div key={e.id} className={styles.item}>
              <div className={styles.itemMain}>
                <span className={styles.amount}>¥{e.amount.toFixed(2)}</span>
                <span className={styles.category}>
                  {[e.category_l1, e.category_l2, e.category_l3].filter(Boolean).join(' / ')}
                </span>
                <button className={styles.action} onClick={() => onEdit(e)} aria-label={`编辑 ${e.id}`} title="编辑">
                  <Icon name="edit" size={16} />
                </button>
                <button className={`${styles.action} ${styles.danger}`} onClick={() => handleDelete(e)} aria-label={`删除 ${e.id}`} title="删除">
                  ×
                </button>
              </div>
              <div className={styles.meta}>
                <span className={styles.time}>{timePartOf(e.expense_date)}</span>
                {e.note && <span> · {e.note}</span>}
              </div>
            </div>
          ))}
        </div>
      ))}

      {query.hasNextPage && (
        <button className={styles.loadMore} onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage}>
          {query.isFetchingNextPage ? '加载中…' : '加载更多'}
        </button>
      )}
    </section>
  )
}
