/**
 * 分类占比树 — 用内联展开替代原一级排行，支持一级→二级→三级就地查看。
 * 百分比按「占直接父级」口径（一级占区间总额），与 buildBreakdownTree 同源。
 */
import { useState } from 'react'
import type { BreakdownNode } from '../expenseUtils'
import styles from './CategoryBreakdown.module.css'

interface RowProps {
  node: BreakdownNode
  depth: number
  parentAmount: number
}

function RankRow({ node, depth, parentAmount }: RowProps) {
  const [expanded, setExpanded] = useState(false)
  const hasChildren = node.children.length > 0
  const percent = parentAmount > 0 ? Math.round((node.amount / parentAmount) * 1000) / 10 : 0

  return (
    <div className={styles.node} data-depth={depth}>
      <button
        type="button"
        className={styles.head}
        onClick={() => hasChildren && setExpanded(!expanded)}
        disabled={!hasChildren}
        aria-expanded={hasChildren ? expanded : undefined}
        title={hasChildren ? (expanded ? '收起下级' : '展开下级') : undefined}
      >
        <span className={styles.name}>
          {hasChildren && <span className={styles.arrow}>{expanded ? '−' : '+'}</span>}
          {node.name}
        </span>
        <span className={styles.value}>¥{node.amount.toFixed(2)} · {percent}%</span>
      </button>
      <div className={styles.track}>
        <div className={styles.fill} style={{ width: `${Math.min(percent, 100)}%` }} />
      </div>
      {expanded && hasChildren && (
        <div className={styles.children}>
          {node.children.map((child) => (
            <RankRow key={child.name} node={child} depth={depth + 1} parentAmount={node.amount} />
          ))}
        </div>
      )}
    </div>
  )
}

export default function CategoryBreakdown({ nodes, total }: { nodes: BreakdownNode[]; total: number }) {
  if (nodes.length === 0) return <p className={styles.empty}>所选时间段暂无数据</p>
  return (
    <div className={styles.tree}>
      {nodes.map((node) => <RankRow key={node.name} node={node} depth={0} parentAmount={total} />)}
      <p className={styles.tip}>点有「+」的分类可展开下级 · 百分比为占上级比例</p>
    </div>
  )
}
