import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearHistory, historyState, record, takeRedo, takeUndo } from './history'
import { defaultEdits } from '@/app/output'

const edits = (brightness: number) => ({ ...defaultEdits(), brightness })

describe('history', () => {
  beforeEach(() => {
    clearHistory()
    vi.useRealTimers()
  })

  it('undoes and redoes a step', () => {
    record({ items: [{ id: 'a', before: edits(0), after: edits(10) }], settings: null, key: 'edits:a:brightness' })
    expect(historyState.canUndo).toBe(true)
    expect(takeUndo()?.items[0]?.before.brightness).toBe(0)
    expect(historyState.canRedo).toBe(true)
    expect(takeRedo()?.items[0]?.after.brightness).toBe(10)
  })

  it('joins a slider drag into one step', () => {
    for (const b of [10, 20, 30]) {
      record({ items: [{ id: 'a', before: edits(b - 10), after: edits(b) }], settings: null, key: 'edits:a:brightness' })
    }
    const step = takeUndo()
    expect(step?.items[0]?.before.brightness).toBe(0)
    expect(step?.items[0]?.after.brightness).toBe(30)
    expect(takeUndo()).toBeNull()
  })

  it('keeps separate changes apart, and a new change clears redo', () => {
    vi.useFakeTimers()
    record({ items: [{ id: 'a', before: edits(0), after: edits(10) }], settings: null, key: 'edits:a:brightness' })
    vi.advanceTimersByTime(1000)
    record({ items: [{ id: 'a', before: edits(10), after: edits(20) }], settings: null, key: 'edits:a:brightness' })
    takeUndo()
    record({ items: [{ id: 'a', before: edits(10), after: edits(15) }], settings: null, key: 'edits:a:contrast' })
    expect(historyState.canRedo).toBe(false)
    expect(takeUndo()?.items[0]?.after.brightness).toBe(15)
    expect(takeUndo()?.items[0]?.after.brightness).toBe(10)
  })
})
