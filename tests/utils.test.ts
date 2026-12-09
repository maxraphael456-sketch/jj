import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  debounce,
  formatBytes,
  initials,
  isOverdue,
  safeJson,
  truncate,
  uid,
} from '@/lib/utils'

describe('initials', () => {
  it('takes the first letter of the first two words', () => {
    expect(initials('Jules Avery')).toBe('JA')
    expect(initials('  jordan   vale  ')).toBe('JV')
    expect(initials('Prince')).toBe('P')
    expect(initials('')).toBe('')
  })
})

describe('formatBytes', () => {
  it('formats across units', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(10 * 1024)).toBe('10 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
    expect(formatBytes(3 * 1024 ** 4)).toBe('3.0 TB')
    // Past terabytes the unit clamps instead of inventing a new label.
    expect(formatBytes(3 * 1024 ** 5)).toBe('3072 TB')
  })
})

describe('truncate', () => {
  it('only adds an ellipsis when it cuts', () => {
    expect(truncate('short', 10)).toBe('short')
    expect(truncate('abcdefghij', 10)).toBe('abcdefghij')
    expect(truncate('abcdefghijk', 10)).toBe('abcdefghij…')
    expect(truncate('abcdef   ghijk', 9)).toBe('abcdef…')
  })
})

describe('safeJson', () => {
  it('falls back instead of throwing', () => {
    expect(safeJson<{ a: number }>('{"a":1}', { a: 0 })).toEqual({ a: 1 })
    expect(safeJson('not json', { a: 0 })).toEqual({ a: 0 })
    expect(safeJson(null, [])).toEqual([])
  })
})

describe('uid', () => {
  it('prefixes and stays unique', () => {
    const a = uid('task')
    const b = uid('task')
    expect(a.startsWith('task_')).toBe(true)
    expect(a).not.toBe(b)
    expect(uid()).not.toContain('_')
  })
})

describe('isOverdue', () => {
  it('is false for completed tasks and empty due dates', () => {
    expect(isOverdue(null)).toBe(false)
    expect(isOverdue(new Date(Date.now() - 86_400_000).toISOString(), true)).toBe(false)
  })

  it('is true for a past date and false for a future one', () => {
    expect(isOverdue(new Date(Date.now() - 3 * 86_400_000).toISOString())).toBe(true)
    expect(isOverdue(new Date(Date.now() + 3 * 86_400_000).toISOString())).toBe(false)
  })
})

describe('debounce', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('calls once with the last arguments', () => {
    const spy = vi.fn()
    const run = debounce(spy, 100)
    run('a')
    run('b')
    run('c')
    expect(spy).not.toHaveBeenCalled()
    vi.advanceTimersByTime(100)
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledWith('c')
  })
})
