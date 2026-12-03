/**
 * 记账录入表单 — 新建 / 编辑共用。
 * 编辑态由父组件用 key={editing?.id ?? 'new'} 重挂载灌入数据。
 */
import { useState, type FormEvent } from 'react'
import CategoryPicker, { type CategoryValue } from './CategoryPicker'
import { incrementCategoryCount } from '../categoryMemory'
import { useCreateExpense, useUpdateExpense } from '../hooks'
import type { Expense, ExpenseCategory } from '../types'
import styles from './ExpenseForm.module.css'

interface Props {
  categories: ExpenseCategory[]
  editing?: Expense | null
  onDone?: () => void
}

function today() {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
function nowTime() {
  return new Date().toTimeString().slice(0, 5)
}

export default function ExpenseForm({ categories, editing, onDone }: Props) {
  const [amount, setAmount] = useState(editing ? String(editing.amount) : '')
  const [category, setCategory] = useState<CategoryValue>({
    l1: editing?.category_l1 ?? '',
    l2: editing?.category_l2 ?? '',
    l3: editing?.category_l3 ?? '',
  })
  const [date, setDate] = useState(editing ? editing.expense_date.slice(0, 10) : today())
  const [time, setTime] = useState(editing ? editing.expense_date.slice(11, 16) || '00:00' : nowTime())
  const [note, setNote] = useState(editing?.note ?? '')

  const createExpense = useCreateExpense()
  const updateExpense = useUpdateExpense()
  const isEditing = editing != null
  const pending = createExpense.isPending || updateExpense.isPending

  function reset() {
    setAmount('')
    setCategory({ l1: '', l2: '', l3: '' })
    setDate(today())
    setTime(nowTime())
    setNote('')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!amount || !category.l1) return
    const payload = {
      amount: Number(amount),
      category_l1: category.l1,
      category_l2: category.l2,
      category_l3: category.l3,
      note: note || undefined,
      expense_date: `${date}T${time}`,
    }
    try {
      if (editing) {
        await updateExpense.mutateAsync({ id: editing.id, payload })
      } else {
        await createExpense.mutateAsync(payload)
        // 仅新建时 +1 频率（编辑不算一次新的使用）
        incrementCategoryCount(category)
      }
      reset()
      onDone?.()
    } catch {
      // 后续接统一 toast
    }
  }

  return (
    <form className={`${styles.form} ${isEditing ? styles.editing : ''}`} onSubmit={handleSubmit}>
      <label className={styles.amountField}>
        <span className={styles.yuan}>¥</span>
        <input
          type="number"
          step="0.01"
          min="0"
          placeholder="0.00"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
      </label>

      <CategoryPicker categories={categories} value={category} onChange={setCategory} />
      {!category.l1 && <p className={styles.hint}>请先选择分类</p>}

      <div className={styles.row}>
        <label className={styles.field}>
          <span>日期</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label className={styles.field}>
          <span>时间</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
        </label>
      </div>

      <input
        className={styles.note}
        placeholder="备注（可选）"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />

      <div className={styles.actions}>
        {isEditing && (
          <button type="button" className={styles.cancel} onClick={() => { reset(); onDone?.() }} disabled={pending}>
            取消
          </button>
        )}
        <button type="submit" className={`${styles.submit} btn-primary`} disabled={pending || !category.l1}>
          {pending ? '保存中…' : isEditing ? '更新记录' : '记一笔'}
        </button>
      </div>
    </form>
  )
}
