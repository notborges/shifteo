import { describe, expect, it } from 'vitest'
import { SHORTCUTS, shortcutFor } from './commands'

const press = (key: string, mods: Partial<Pick<KeyboardEvent, 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'>> = {}) =>
  shortcutFor({ key, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...mods } as KeyboardEvent)?.command

describe('shortcutFor', () => {
  it('finds plain letter shortcuts', () => {
    expect(press('r')).toBe('rotate-right')
    expect(press('R', { shiftKey: true })).toBe('rotate-left')
    expect(press('3')).toBe('format')
  })

  it('tells a letter from the same letter with ⌘ or Ctrl', () => {
    expect(press('c')).toBe('crop')
    expect(press('c', { metaKey: true })).toBe('copy')
    expect(press('c', { ctrlKey: true })).toBe('copy')
    expect(press('s', { metaKey: true })).toBe('download-all')
    expect(press('s')).toBeUndefined()
  })

  it('leaves ⇧⌘ and Alt combinations to the browser', () => {
    expect(press('C', { metaKey: true, shiftKey: true })).toBeUndefined()
    expect(press('r', { altKey: true })).toBeUndefined()
  })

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
