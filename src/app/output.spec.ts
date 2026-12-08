import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, buildConvertOpts, defaultEdits, finalCrop, lookKey, normalizeSettings, outputDimensions, targetFormat } from './output'
import type { OutputSettings, WorkItem } from './types'

const item = (width: number, height: number) => ({ width, height, edits: defaultEdits() })
const size = (patch: Partial<OutputSettings>): OutputSettings => ({ ...DEFAULT_SETTINGS, resizeMode: 'size', ...patch })

describe('output size', () => {
  it('fits inside a box without enlarging', () => {
    expect(outputDimensions(item(4000, 3000), size({ width: 1920, height: 1920, fit: 'inside' }))).toEqual({ width: 1920, height: 1440 })
    expect(outputDimensions(item(800, 600), size({ width: 1920, height: 1920, fit: 'inside' }))).toEqual({ width: 800, height: 600 })
  })

  it('follows the picture when only one side is set', () => {
    expect(outputDimensions(item(4000, 3000), size({ width: null, height: 600 }))).toEqual({ width: 800, height: 600 })
  })

  it('fills a box exactly by cropping the middle', () => {
    const s = size({ width: 1080, height: 1080, fit: 'cover' })
    expect(outputDimensions(item(4000, 3000), s)).toEqual({ width: 1080, height: 1080 })
    const crop = finalCrop(item(4000, 3000), s)!
    expect(crop.width * 4000).toBeCloseTo(3000)
    expect(crop.x).toBeCloseTo(0.125)
    const opts = buildConvertOpts({ ...item(4000, 3000), sourceFormat: 'jpeg' } as unknown as WorkItem, s)
    expect(opts.crop).toEqual({ x: 500, y: 0, width: 3000, height: 3000 })
    expect([opts.width, opts.height]).toEqual([1080, 1080])
  })

  it('keeps the chosen part when filling', () => {
    const left = finalCrop(item(4000, 3000), size({ width: 1080, height: 1080, fit: 'cover', anchor: 'l' }))!
    expect(left.x).toBeCloseTo(0)
    const right = finalCrop(item(4000, 3000), size({ width: 1080, height: 1080, fit: 'cover', anchor: 'br' }))!
    expect(right.x + right.width).toBeCloseTo(1)
    const top = finalCrop(item(3000, 4000), size({ width: 1080, height: 1080, fit: 'cover', anchor: 't' }))!
    expect(top.y).toBeCloseTo(0)
  })

  it('aims a size target under the original file too', () => {
    const opts = buildConvertOpts({ ...item(800, 600), size: 120_000, sourceFormat: 'jpeg' } as unknown as WorkItem, { ...DEFAULT_SETTINGS, qualityMode: 'size', targetKB: 250 })
    expect(opts.targetBytes).toBe(120_000)
    expect(opts.quality).toBeUndefined()
  })

  it('stretches to the exact size', () => {
    expect(outputDimensions(item(4000, 3000), size({ width: 1000, height: 1000, fit: 'stretch' }))).toEqual({ width: 1000, height: 1000 })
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
  it('uses the chosen format', () => {
    expect(targetFormat({ sourceFormat: 'png' }, { ...DEFAULT_SETTINGS, format: 'avif' })).toBe('avif')
  })

  it('keeps the original format when it can be written, and picks one that can when not', () => {
    const original = { ...DEFAULT_SETTINGS, format: 'original' as const }
    expect(targetFormat({ sourceFormat: 'png' }, original)).toBe('png')
    expect(targetFormat({ sourceFormat: 'heic' }, original)).toBe('jpeg')
    expect(targetFormat({ sourceFormat: 'svg' }, original)).toBe('png')
  })
})

describe('look key', () => {
  const opts = buildConvertOpts({ ...item(800, 600), size: 120_000, sourceFormat: 'jpeg' } as unknown as WorkItem, DEFAULT_SETTINGS)

  it('ignores format and quality, which change the file but not the picture', () => {
    expect(lookKey({ ...opts, to: 'png', quality: 40 })).toBe(lookKey({ ...opts, to: 'avif', quality: 90 }))
  })

  it('changes with anything that changes the picture', () => {
    expect(lookKey({ ...opts, width: 400 })).not.toBe(lookKey(opts))
  })
})
