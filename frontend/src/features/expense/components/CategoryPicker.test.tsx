/** 分类选择器交互测试 — 三级级联 + 搜索 + 常用 + 上次选择回填（真实分类树快照）。 */
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import CategoryPicker from './CategoryPicker'
import { mockCategories } from '@/mocks/fixtures/expense'
import {
  recordCategorySelected, incrementCategoryCount, decrementCategoryCount,
} from '../categoryMemory'

const empty = { l1: '', l2: '', l3: '' }
const LAST_KEY = 'expense_last_category'
const FREQ_KEY = 'expense_category_counts'
// 真实树里的完整路径：日常消费 / 一日三餐 / 早餐、出行/交通工具 / 汽车 / 加油
const BREAKFAST = { l1: '日常消费', l2: '一日三餐', l3: '早餐' }
const FUEL = { l1: '出行/交通工具', l2: '汽车', l3: '加油' }

beforeEach(() => {
  localStorage.clear()
})

describe('CategoryPicker 三级选择', () => {
  it('点击触发按钮展开一级分类', () => {
    render(<CategoryPicker categories={mockCategories} value={empty} onChange={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /选择分类/ }))
    expect(screen.getByText('日常消费')).toBeInTheDocument()
    expect(screen.getByText('出行/交通工具')).toBeInTheDocument()
  })

  it('沿三级路径选择后回调完整的 l1/l2/l3', () => {
    const onChange = vi.fn()
    render(<CategoryPicker categories={mockCategories} value={empty} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /选择分类/ }))
    fireEvent.click(screen.getByText('日常消费')) // 一级 → 展开二级
    fireEvent.click(screen.getAllByText('一日三餐')[0]) // 二级 → 展开三级
    fireEvent.click(screen.getAllByText('早餐')[0]) // 三级 → 选中
    expect(onChange).toHaveBeenCalledWith(BREAKFAST)
  })
})

describe('CategoryPicker 搜索与记忆', () => {
  it('搜索关键字命中完整路径，点击直接选中', () => {
    const onChange = vi.fn()
    render(<CategoryPicker categories={mockCategories} value={empty} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /选择分类/ }))
    fireEvent.change(screen.getByPlaceholderText('搜索分类…'), { target: { value: '早餐' } })
    const hit = screen.getByRole('button', { name: '日常消费 / 一日三餐 / 早餐' })
    fireEvent.click(hit)
    expect(onChange).toHaveBeenCalledWith(BREAKFAST)
  })

  it('无匹配时给出空提示', () => {
    render(<CategoryPicker categories={mockCategories} value={empty} onChange={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /选择分类/ }))
    fireEvent.change(screen.getByPlaceholderText('搜索分类…'), { target: { value: '不存在的分类' } })
    expect(screen.getByText('无匹配分类')).toBeInTheDocument()
  })

  it('显示最近常用的 Top 分类', () => {
    // 制造频率数据：早餐 3 次、加油 1 次，且都是最近使用
    for (let i = 0; i < 3; i++) incrementCategoryCount(BREAKFAST)
    incrementCategoryCount(FUEL)
    render(<CategoryPicker categories={mockCategories} value={empty} onChange={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /选择分类/ }))
    expect(screen.getByText('常用分类')).toBeInTheDocument()
    const options = screen.getAllByRole('button').map((b) => b.textContent)
    expect(options.indexOf('日常消费 / 一日三餐 / 早餐')).toBeLessThan(options.indexOf('出行/交通工具 / 汽车 / 加油'))
  })

  it('无显式选择时回填上次选中的分类', () => {
    recordCategorySelected(FUEL)
    const onChange = vi.fn()
    render(<CategoryPicker categories={mockCategories} value={empty} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /选择分类/ }))
    // 面包屑应定位到 l1=出行/交通工具 / l2=汽车，且三级列表出现 加油
    expect(screen.getAllByText('加油').length).toBeGreaterThan(0)
  })

  it('删除计数后常用分类可消失', () => {
    incrementCategoryCount(BREAKFAST)
    decrementCategoryCount(BREAKFAST)
    const stored = JSON.parse(localStorage.getItem(FREQ_KEY) ?? '{}')
    expect(stored).toEqual({})
  })
})

describe('categoryMemory 存储约定', () => {
  it('写入上次选择与频率使用约定的 localStorage key', () => {
    recordCategorySelected(BREAKFAST)
    incrementCategoryCount(BREAKFAST)
    expect(localStorage.getItem(LAST_KEY)).toContain('早餐')
    expect(localStorage.getItem(FREQ_KEY)).toContain('日常消费|一日三餐|早餐')
  })
})
