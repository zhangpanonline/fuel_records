/** 记账主页 — 录入/编辑表单 + 6 卡摘要 + 明细列表（顺序对齐 v1）。 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import AppHeader from '@/shared/ui/AppHeader'
import PullToRefresh from '@/shared/ui/PullToRefresh'
import ExpenseForm from '../components/ExpenseForm'
import ExpenseSummaryCards from '../components/ExpenseSummaryCards'
import ExpenseList from '../components/ExpenseList'
import { useCategories, useMultiSummary, expenseKeys } from '../hooks'
import type { Expense } from '../types'
import styles from './ExpenseHome.module.css'

export default function ExpenseHome() {
  const [editing, setEditing] = useState<Expense | null>(null)
  const qc = useQueryClient()
  const categories = useCategories().data ?? []
  const summary = useMultiSummary().data

  const handleRefresh = () => qc.invalidateQueries({ queryKey: expenseKeys.all })

  function handleEdit(e: Expense) {
    setEditing(e)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="page">
      <AppHeader title="记账" />
      <main className={styles.body}>
        <nav className={styles.shortcuts}>
          <Link to="/expense/stats" className={styles.shortcut}>统计</Link>
          <Link to="/expense/categories" className={styles.shortcut}>分类管理</Link>
        </nav>
        <PullToRefresh onRefresh={handleRefresh}>
          <ExpenseForm
            key={editing?.id ?? 'new'}
            categories={categories}
            editing={editing}
            onDone={() => setEditing(null)}
          />
          <ExpenseSummaryCards data={summary ?? null} />
          <ExpenseList filters={{}} onEdit={handleEdit} />
        </PullToRefresh>
      </main>
    </div>
  )
}
