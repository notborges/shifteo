import { describe, expect, it } from 'vitest'
import { EFFECTS, NO_EFFECT, applyEffect, effectFor, normalizeEffect } from '.'

/** A small gradient with a few colours in it. */
function picture(w = 16, h = 12) {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      data[i] = (x * 255) / (w - 1)
      data[i + 1] = (y * 255) / (h - 1)
      data[i + 2] = ((x + y) * 255) / (w + h - 2)
      data[i + 3] = 255
    }
  }
  return { data, width: w, height: h }
}

describe('normalizeEffect', () => {
  it('falls back to no effect for anything unknown', () => {
    expect(normalizeEffect(undefined)).toEqual(NO_EFFECT)
    expect(normalizeEffect({ kind: 'sparkles' as never })).toEqual(NO_EFFECT)
  })

  it('clamps the size and replaces an unknown style with the default', () => {
    const spec = EFFECTS.find(e => e.kind === 'pixelate')!
    expect(normalizeEffect({ kind: 'pixelate', size: 9999, style: 'nope' })).toEqual({ kind: 'pixelate', size: spec.max, style: spec.style })
    expect(normalizeEffect({ kind: 'pixelate', size: -4, style: 'round' })).toEqual({ kind: 'pixelate', size: spec.min, style: 'round' })
  })

  it('gives every effect valid defaults', () => {
    for (const spec of EFFECTS) expect(normalizeEffect(effectFor(spec.kind))).toEqual(effectFor(spec.kind))
  })
})

describe('applyEffect', () => {
  it('leaves the picture alone with no effect', () => {
    const img = picture()
    expect(applyEffect(img, NO_EFFECT)).toBe(img)
  })

  it('posterizes to the number of colours asked for, taken from the picture', () => {
    const out = applyEffect(picture(), { kind: 'posterize', size: 3, style: 'colour' })
    const colours = new Set<string>()
    for (let i = 0; i < out.data.length; i += 4) colours.add(`${out.data[i]},${out.data[i + 1]},${out.data[i + 2]}`)
    expect(colours.size).toBeLessThanOrEqual(3)
    expect(colours.size).toBeGreaterThan(1)
  })

  it('halftones with nothing but paper where the picture is white', () => {
    const img = picture(24, 24)
    for (let i = 0; i < img.data.length; i += 4) img.data[i] = img.data[i + 1] = img.data[i + 2] = i < img.data.length / 2 ? 255 : 0
    const out = applyEffect(img, { kind: 'halftone', size: 6, style: 'mono' })
    // Top half white: paper. Bottom half black: nearly all ink.
    expect(out.data[(2 * 24 + 2) * 4]).toBeGreaterThan(230)
    expect(out.data[(20 * 24 + 12) * 4]).toBeLessThan(60)
  })

  it('dithers mono to just ink and paper', () => {
    const out = applyEffect(picture(), { kind: 'dither', size: 1, style: 'bit' })
    const colours = new Set<string>()
    for (let i = 0; i < out.data.length; i += 4) colours.add(`${out.data[i]},${out.data[i + 1]},${out.data[i + 2]}`)
    expect(colours.size).toBe(2)
  })

  it('pixelates into flat blocks', () => {
    const out = applyEffect(picture(16, 16), { kind: 'pixelate', size: 4, style: 'square' })
    const at = (x: number, y: number) => out.data[(y * 16 + x) * 4]
    expect(at(0, 0)).toBe(at(3, 3))
    expect(at(4, 0)).toBe(at(7, 3))
  })

  it('draws the same grain every time, so the preview and the file match', () => {
    const fx = { kind: 'grain' as const, size: 50, style: 'fine' }
    expect(applyEffect(picture(), fx).data).toEqual(applyEffect(picture(), fx).data)
  })

  it('keeps transparency', () => {
    const img = picture()
    img.data[3] = 0
    for (const kind of ['posterize', 'duotone', 'grain', 'dither'] as const) {
      expect(applyEffect(img, effectFor(kind)).data[3]).toBe(0)
    }
  })

  it('keeps the size of an ImageData', () => {
    // ImageData keeps width and height as getters, which object spread drops.
    class Like {
      constructor(readonly data: Uint8ClampedArray, private w: number, private h: number) {}
      get width() { return this.w }
      get height() { return this.h }
    }
    const p = picture()
    const img = new Like(p.data, p.width, p.height)
    const fx = applyEffect(img, effectFor('posterize'))
    expect([fx.width, fx.height]).toEqual([p.width, p.height])
  })
})

describe('the preview draws what the file will hold', () => {
  /** A flat picture, so a smaller copy of it is the same picture. */
  const flat = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(128) })

  it('scales the cell size with the preview', () => {
    // A 4px block in the file is a 2px block in a preview drawn at half size.
    const img = picture(8, 8)
    const out = applyEffect(img, { kind: 'pixelate', size: 4, style: 'square' }, 0.5)
    const at = (x: number, y: number) => out.data[(y * 8 + x) * 4]
    expect(at(0, 0)).toBe(at(1, 1))
    expect(at(2, 0)).not.toBe(at(0, 0))
  })

  it('puts the same grain on the same file pixel', () => {
    const fx = { kind: 'grain' as const, size: 60, style: 'coarse' }
    const file = applyEffect(flat(32, 32), fx).data
    const preview = applyEffect(flat(16, 16), fx, 0.5).data
    for (const [x, y] of [[0, 0], [3, 7], [15, 15]] as const) {
      expect(preview[(y * 16 + x) * 4]).toBe(file[(y * 2 * 32 + x * 2) * 4])
    }
  })
})
