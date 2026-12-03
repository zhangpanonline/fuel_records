/**
 * 三级分类选择器 — 面包屑步进 + 搜索 + 最近常用 + 上次选择回填。
 * 恢复 v1 的搜索与频率记忆（Escaping 克制版时删过，现按用户要求找回）。
 * 数据 key 统一用 name 三元组（v2 不存 id），localStorage 逻辑抽到 categoryMemory.ts。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ExpenseCategory } from '../types'
import {
  flattenTree, getFrequentCategories, readLastSelection, recordCategorySelected,
} from '../categoryMemory'
import styles from './CategoryPicker.module.css'

export interface CategoryValue {
  l1: string
  l2: string
  l3: string
}

interface Props {
  categories: ExpenseCategory[]
  value: CategoryValue
  onChange: (v: CategoryValue) => void
}

function pathLabel(v: CategoryValue): string {
  return [v.l1, v.l2, v.l3].filter(Boolean).join(' / ')
}

export default function CategoryPicker({ categories, value, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  // level: 0 选一级, 1 选二级, 2 选三级
  const [level, setLevel] = useState(0)
  const [l1, setL1] = useState(value.l1)
  const [l2, setL2] = useState(value.l2)
  const wrapRef = useRef<HTMLDivElement>(null)

  const allPaths = useMemo(() => flattenTree(categories), [categories])

  // 搜索命中：名称包含关键字的终点路径
  const q = search.trim().toLowerCase()
  const searchResults = useMemo(
    () => (q ? allPaths.filter((p) => pathLabel(p).toLowerCase().includes(q)) : []),
    [allPaths, q],
  )

  // 最近常用（面板打开且没在搜索时算，避免无关渲染开销）
  const frequent = useMemo(
    () => (open && !q ? getFrequentCategories(categories) : []),
    [open, q, categories],
  )

  const l1List = categories
  const l2List = l1 ? categories.find((c) => c.name === l1)?.children ?? [] : []
  const l3List = l1 && l2 ? l2List.find((c) => c.name === l2)?.children ?? [] : []
  const currentList = level === 0 ? l1List : level === 1 ? l2List : l3List

  const label = pathLabel(value) || '选择分类'

  // 点面板外部关闭（搜索框保持焦点，不适用 blur 关闭）
  useEffect(() => {
    if (!open) return
    function onDown(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false)
        setSearch('')
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  function commit(v: CategoryValue) {
    recordCategorySelected(v)
    onChange(v)
    setOpen(false)
    setSearch('')
  }

  function openPicker() {
    if (!open) {
      setLevel(0)
      setL1(value.l1)
      setL2(value.l2)
      setSearch('')
      // 没有显式选择时，回填上次用过的分类（展开到它所在层级 + 写回表单）
      if (!value.l1) {
        const last = readLastSelection()
        if (last?.l1 && allPaths.some((p) => pathLabel(p) === pathLabel(last))) {
          setL1(last.l1)
          setL2(last.l2)
          setLevel(last.l3 ? 2 : last.l2 ? 1 : 0)
          onChange(last)
        }
      }
    }
    setOpen(!open)
  }

  function pick(node: ExpenseCategory) {
    if (level === 0) {
      setL1(node.name)
      setL2('')
      if (node.children.length > 0) setLevel(1)
      else commit({ l1: node.name, l2: '', l3: '' })
    } else if (level === 1) {
      setL2(node.name)
      if (node.children.length > 0) setLevel(2)
      else commit({ l1, l2: node.name, l3: '' })
    } else {
      commit({ l1, l2, l3: node.name })
    }
  }

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <button type="button" className={styles.trigger} onClick={openPicker}>
        <span className={value.l1 ? styles.value : styles.placeholder}>{label}</span>
        <span className={styles.caret}>{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div
          className={styles.panel}
          onClick={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
        >
          <input
            className={styles.search}
            placeholder="搜索分类…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />

          {q ? (
            <div className={styles.options}>
              {searchResults.length === 0 && <p className={styles.empty}>无匹配分类</p>}
              {searchResults.map((p) => (
                <button key={pathLabel(p)} type="button" className={styles.option} onClick={() => commit(p)}>
                  <span>{pathLabel(p)}</span>
                </button>
              ))}
            </div>
          ) : (
            <>
              {frequent.length > 0 && (
                <div className={styles.frequent}>
                  <div className={styles.groupLabel}>常用分类</div>
                  <div className={styles.options}>
                    {frequent.map((p) => (
                      <button key={`f-${pathLabel(p)}`} type="button" className={styles.option} onClick={() => commit(p)}>
                        <span>{pathLabel(p)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className={styles.crumbs}>
                <button type="button" className={level === 0 ? styles.crumbActive : ''} onClick={() => setLevel(0)}>
                  全部分类
                </button>
                {level >= 1 && l1 && (
                  <>
                    <span className={styles.sep}>/</span>
                    <button type="button" className={level === 1 ? styles.crumbActive : ''} onClick={() => setLevel(1)}>
                      {l1}
                    </button>
                  </>
                )}
                {level >= 2 && l2 && (
                  <>
                    <span className={styles.sep}>/</span>
                    <span className={styles.crumbActive}>{l2}</span>
                  </>
                )}
              </div>

              <div className={styles.options}>
                {currentList.length === 0 && <p className={styles.empty}>该分类下没有子分类</p>}
                {currentList.map((node) => (
                  <button key={node.id} type="button" className={styles.option} onClick={() => pick(node)}>
                    <span>{node.name}</span>
                    {node.children.length > 0 && <span className={styles.next}>›</span>}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
