import { reactive, toRaw } from 'vue'
import type { ImageEdits, OutputSettings } from '@/app/types'

/*
 * Undo and redo for what you change: each image's edits (rotate, crop, light, effects) and the
 * output settings (format, quality, size). A step remembers the before and after of what it
 * touched. Changes to the same thing in quick succession, like dragging a slider, are one step.
 */

interface ItemChange {
  id: string
  before: ImageEdits
  after: ImageEdits
}

interface Step {
  items: ItemChange[]
  settings: { before: OutputSettings; after: OutputSettings } | null
  /** What was changed, so a run of the same change joins one step. */
  key: string
  at: number
}

/** Things changed by dragging or typing, where many changes in a row are one step. */
const CONTINUOUS = new Set(['brightness', 'contrast', 'saturation', 'sharpness', 'effect', 'quality', 'scale', 'targetKB', 'width', 'height', 'background'])

/** A key for a change, which joins a run of the same continuous change into one step. */
export function changeKey(scope: string, keys: string[]): string {
  const joinable = keys.length > 0 && keys.every(k => CONTINUOUS.has(k))
  return joinable ? `${scope}:${[...keys].sort().join(',')}` : `${scope}:${keys.join(',')}:${Math.random()}`
}

/** Changes closer together than this, to the same thing, are one step. */
const JOIN_MS = 700
const LIMIT = 100

const past: Step[] = []
const future: Step[] = []
/** Counts the stacks for the buttons: the stacks themselves hold copies, not reactive state. */
export const historyState = reactive({ canUndo: false, canRedo: false })

function sync() {
  historyState.canUndo = past.length > 0
  historyState.canRedo = future.length > 0
}

export function snapshot<T>(value: T): T {
  return structuredClone(toRaw(value))
}

/** Remember a change that just happened. `key` names it, like `edits:<id>:brightness`. */
export function record(change: Omit<Step, 'at'>) {
  const now = Date.now()
  const last = past.at(-1)
  if (last && last.key === change.key && now - last.at < JOIN_MS) {
    // The same change again: keep the first before, take the newest after.
    for (const item of change.items) {
      const prior = last.items.find(i => i.id === item.id)
      if (prior) prior.after = item.after
      else last.items.push(item)
    }
    if (change.settings && last.settings) last.settings.after = change.settings.after
    last.at = now
  } else {
    past.push({ ...change, at: now })
    if (past.length > LIMIT) past.shift()
  }
  future.length = 0
  sync()
}

/** The step to undo, moved to the redo stack; null when there is none. */
export function takeUndo(): Step | null {
  const step = past.pop() ?? null
  if (step) future.push(step)
  sync()
  return step
}

/** The step to redo, moved back to the undo stack. */
export function takeRedo(): Step | null {
  const step = future.pop() ?? null
  if (step) past.push(step)
  sync()
  return step
}

export function clearHistory() {
  past.length = 0
  future.length = 0
  sync()
}

export type { Step }
