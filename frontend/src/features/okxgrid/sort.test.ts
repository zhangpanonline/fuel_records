import { describe, expect, it } from 'vitest'
import { compareValues, toggleSort } from './sort'

describe('sort', () => {
  it('首次点击按从大到小，再点同一列切换为从小到大，点其它列重置为从大到小', () => {
    const first = toggleSort(null, 'price')
    expect(first).toEqual({ key: 'price', dir: 'desc' })
    expect(toggleSort(first, 'price')).toEqual({ key: 'price', dir: 'asc' })
    expect(toggleSort({ key: 'price', dir: 'asc' }, 'profit')).toEqual({
      key: 'profit',
      dir: 'desc',
    })
  })

  it('空值无论升降序都排在最后', () => {
    expect(compareValues(null, 5, 'desc')).toBeGreaterThan(0)
    expect(compareValues(null, 5, 'asc')).toBeGreaterThan(0)
    expect(compareValues(3, null, 'desc')).toBeLessThan(0)
    expect(compareValues(2, 10, 'desc')).toBeGreaterThan(0)
    expect(compareValues(2, 10, 'asc')).toBeLessThan(0)
  })
})
