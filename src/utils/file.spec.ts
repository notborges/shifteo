import { describe, expect, it } from 'vitest'
import { uniqueName } from './file'

describe('uniqueName', () => {
  it('numbers a name already in the ZIP, keeping the extension', () => {
    const used = new Set<string>()
    expect(['clip.mp4', 'clip.mp4', 'clip.mp4'].map(n => uniqueName(n, used))).toEqual(['clip.mp4', 'clip-2.mp4', 'clip-3.mp4'])
  })

  it('skips a number another file already has', () => {
    const used = new Set<string>()
    expect(['clip-2.mp4', 'clip.mp4', 'clip.mp4'].map(n => uniqueName(n, used))).toEqual(['clip-2.mp4', 'clip.mp4', 'clip-3.mp4'])
  })

  it('handles a name without an extension', () => {
    const used = new Set<string>(['notes'])
    expect(uniqueName('notes', used)).toBe('notes-2')
  })
})
