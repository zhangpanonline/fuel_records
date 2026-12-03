/**
 * 分类管理页 — 三级分类树的展开/折叠、重命名、新增子分类、删除。
 * 删除有子节点的分类会被后端拒绝，这里给出提示。
 */
import { useState } from 'react'
import AppHeader from '@/shared/ui/AppHeader'
import Icon from '@/shared/ui/Icon'
import {
  useCategories, useCreateCategory, useUpdateCategory, useDeleteCategory,
} from '../hooks'
import { countCategories, MAX_CATEGORY_LEVEL } from '../expenseUtils'
import type { ExpenseCategory } from '../types'
import styles from './ExpenseCategories.module.css'

interface ModalState {
  mode: 'add' | 'rename'
  target: ExpenseCategory
}

export default function ExpenseCategories() {
  const { data: tree = [] } = useCategories()
  const createCategory = useCreateCategory()
  const updateCategory = useUpdateCategory()
  const deleteCategory = useDeleteCategory()
  const [openIds, setOpenIds] = useState<number[]>([])
  const [modal, setModal] = useState<ModalState | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  function toggle(id: number) {
    setOpenIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])
  }

  function openAdd(parent: ExpenseCategory) {
    // 三级为上限：三级节点不能再加子分类
    if (parent.level >= MAX_CATEGORY_LEVEL) {
      setError(`分类最多 ${MAX_CATEGORY_LEVEL} 级，不能再添加子分类`)
      return
    }
    setModal({ mode: 'add', target: parent })
    setName('')
    setError('')
  }
  function openRename(target: ExpenseCategory) {
    setModal({ mode: 'rename', target })
    setName(target.name)
    setError('')
  }

  async function handleConfirm() {
    if (!modal || !name.trim()) return
    try {
      if (modal.mode === 'add') {
        await createCategory.mutateAsync({ name: name.trim(), parent_id: modal.target.id })
        setOpenIds((prev) => [...prev, modal.target.id]) // 展开父节点显示新分类
      } else {
        await updateCategory.mutateAsync({ id: modal.target.id, payload: { name: name.trim() } })
      }
      setModal(null)
      setError('')
    } catch {
      setError('操作失败，请重试')
    }
  }

  async function handleDelete(cat: ExpenseCategory) {
    if (!window.confirm(`确定删除分类「${cat.name}」吗？`)) return
    setError('')
    try {
      await deleteCategory.mutateAsync(cat.id)
    } catch {
      setError('删除失败：请先删除它的子分类')
    }
  }

  function renderNode(cat: ExpenseCategory, depth: number) {
    const hasChildren = cat.children.length > 0
    const isOpen = openIds.includes(cat.id)
    return (
      <div key={cat.id}>
        <div className={styles.row} style={{ paddingLeft: `${depth * 18 + 12}px` }}>
          <button
            className={`${styles.expand} ${isOpen ? styles.open : ''}`}
            onClick={() => hasChildren && toggle(cat.id)}
            disabled={!hasChildren}
            aria-label={isOpen ? '折叠' : '展开'}
          >
            {hasChildren ? '›' : '·'}
          </button>
          <span className={styles.name}>{cat.name}</span>
          <span className={styles.level}>L{cat.level}</span>
          {cat.level < MAX_CATEGORY_LEVEL && (
            <button className={styles.iconBtn} onClick={() => openAdd(cat)} title="加子分类" aria-label="加子分类">+</button>
          )}
          <button className={styles.iconBtn} onClick={() => openRename(cat)} title="重命名" aria-label="重命名">
            <Icon name="edit" size={14} />
          </button>
          <button className={`${styles.iconBtn} ${styles.danger}`} onClick={() => handleDelete(cat)} title="删除" aria-label="删除">×</button>
        </div>
        {isOpen && cat.children.map((child) => renderNode(child, depth + 1))}
      </div>
    )
  }

  return (
    <div className="page">
      <AppHeader title="分类管理" />
      <main className={styles.body}>
        <div className={styles.header}>
          <span>共 {countCategories(tree)} 个分类</span>
          <button className={styles.rootAdd} onClick={() => {
            setModal({ mode: 'add', target: { id: 0, name: '根', level: 0, sort_order: 0, children: [] } })
            setName('')
            setError('')
          }}>+ 新增一级分类</button>
        </div>

        {error && <p className={styles.error}>{error}</p>}

        <div className={styles.tree}>
          {tree.map((cat) => renderNode(cat, 0))}
        </div>

        {modal && (
          <div className={styles.modalBackdrop} onClick={() => setModal(null)}>
            <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
              <h3>{modal.mode === 'add' ? `在「${modal.target.name}」下新增` : `重命名「${modal.target.name}」`}</h3>
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleConfirm()}
                placeholder="分类名称"
              />
              {error && <p className={styles.error}>{error}</p>}
              <div className={styles.modalActions}>
                <button onClick={() => setModal(null)}>取消</button>
                <button className="btn-primary" onClick={handleConfirm} disabled={!name.trim()}>确定</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
