import { describe, expect, it } from 'vitest'
import { SHORTCUTS } from './commands'

describe('shortcutFor', () => {
  it('gives every key one meaning', () => {
    const seen = new Set<string>()
    for (const s of SHORTCUTS) {
      for (const key of s.match ?? []) {
        const id = `${s.mod ? 'mod+' : ''}${s.shift ? 'shift+' : ''}${key}`
        expect(seen.has(id), id).toBe(false)
        seen.add(id)
      }
    }
  })
})
