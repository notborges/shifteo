/*
 * Settings and edits kept in local storage. Saving waits until a drag or a run of typing
 * stops, rather than writing on every step; anything still waiting is written when the page
 * is hidden or closed.
 */

const WRITE_DELAY_MS = 300

export function readJSON<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) as T : null
  } catch {
    return null
  }
}

export function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage can be unavailable (private mode, blocked site data). Nothing to do.
  }
}

const pending = new Map<string, () => unknown>()
let timer: ReturnType<typeof setTimeout> | null = null

function flush() {
  if (timer) clearTimeout(timer)
  timer = null
  for (const [key, value] of pending) writeJSON(key, value())
  pending.clear()
}

/** Write `value()` under `key` once changes stop. Later calls for the same key replace earlier ones. */
export function writeSoon(key: string, value: () => unknown) {
  pending.set(key, value)
  if (timer) clearTimeout(timer)
  timer = setTimeout(flush, WRITE_DELAY_MS)
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush()
  })
}
