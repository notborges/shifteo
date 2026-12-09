import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, buildConvertOpts, defaultEdits, lookKey, normalizeSettings, targetFormat } from './output'
import type { WorkItem } from './types'

const item = (width: number, height: number) => ({ width, height, edits: defaultEdits() })

describe('output size', () => {
  it('aims a size target under the original file too', () => {
    const opts = buildConvertOpts({ ...item(800, 600), size: 120_000, sourceFormat: 'jpeg' } as unknown as WorkItem, { ...DEFAULT_SETTINGS, qualityMode: 'size', targetKB: 250 })
    expect(opts.targetBytes).toBe(120_000)
    expect(opts.quality).toBeUndefined()
  })

  it('moves an old "longest side" setting to a size box', () => {
    const s = normalizeSettings({ resizeMode: 'fit', longEdge: 1280, quality: 70 })
    expect(s).toMatchObject({ resizeMode: 'size', width: 1280, height: 1280, fit: 'inside', quality: 70 })
    expect('longEdge' in s).toBe(false)
  })

  it('puts anything unknown or out of range in saved settings back to its default', () => {
    const s = normalizeSettings({ format: 'gif', quality: 400, anchor: 'middle', width: null, height: 'tall', scale: -3 })
    expect(s).toMatchObject({ format: DEFAULT_SETTINGS.format, quality: 100, anchor: 'c', width: null, height: DEFAULT_SETTINGS.height, scale: 1 })
  })
})

describe('target format', () => {
  it('keeps the original format when it can be written, and picks one that can when not', () => {
    const original = { ...DEFAULT_SETTINGS, format: 'original' as const }
    expect(targetFormat({ sourceFormat: 'png' }, original)).toBe('png')
    expect(targetFormat({ sourceFormat: 'heic' }, original)).toBe('jpeg')
    expect(targetFormat({ sourceFormat: 'svg' }, original)).toBe('png')
  })
})

describe('look key', () => {
  const opts = buildConvertOpts({ ...item(800, 600), size: 120_000, sourceFormat: 'jpeg' } as unknown as WorkItem, DEFAULT_SETTINGS)

  it('changes with anything that changes the picture', () => {
    expect(lookKey({ ...opts, width: 400 })).not.toBe(lookKey(opts))
  })
})
