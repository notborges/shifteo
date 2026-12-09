import { describe, expect, it } from 'vitest'
import { uniqueName } from './file'

describe('uniqueName', () => {
  it('numbers a name already in the ZIP, keeping the extension', () => {
    const used = new Set<string>()
    expect(['clip.mp4', 'clip.mp4', 'clip.mp4'].map(n => uniqueName(n, used))).toEqual(['clip.mp4', 'clip-2.mp4', 'clip-3.mp4'])
  })
})
