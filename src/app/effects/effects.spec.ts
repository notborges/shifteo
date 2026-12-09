import { describe, expect, it } from 'vitest'
import { applyEffect, effectFor } from '.'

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

describe('applyEffect', () => {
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
})

describe('the preview draws what the file will hold', () => {
  /** A flat picture, so a smaller copy of it is the same picture. */
  const flat = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(128) })

  it('puts the same grain on the same file pixel', () => {
    const fx = { kind: 'grain' as const, size: 60, style: 'coarse' }
    const file = applyEffect(flat(32, 32), fx).data
    const preview = applyEffect(flat(16, 16), fx, 0.5).data
    for (const [x, y] of [[0, 0], [3, 7], [15, 15]] as const) {
      expect(preview[(y * 16 + x) * 4]).toBe(file[(y * 2 * 32 + x * 2) * 4])
    }
  })
})
