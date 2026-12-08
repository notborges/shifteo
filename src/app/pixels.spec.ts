import { describe, expect, it } from 'vitest'
import { applyTone, type Tone } from './pixels'

const NONE: Tone = { brightness: 0, contrast: 0, saturation: 0, sharpness: 0, filter: 'none' }
const px = () => ({ width: 1, height: 1, data: new Uint8ClampedArray([200, 100, 50, 255]) })

describe('applyTone', () => {
  it('leaves pixels alone with no edits', () => {
    const image = px()
    expect(applyTone(image, NONE)).toBe(image)
  })

  it('removes colour at saturation −100', () => {
    const [r, g, b] = applyTone(px(), { ...NONE, saturation: -100 }).data
    expect(r).toBe(g)
    expect(g).toBe(b)
  })

  it('brightens and keeps alpha', () => {
    const out = applyTone(px(), { ...NONE, brightness: 30 }).data
    expect(out[1]!).toBeGreaterThan(100)
    expect(out[3]).toBe(255)
  })

  it('keeps the size of an ImageData, whose width and height are getters', () => {
    class Like {
      constructor(readonly data: Uint8ClampedArray, private w: number, private h: number) {}
      get width() { return this.w }
      get height() { return this.h }
    }
    const toned = applyTone(new Like(new Uint8ClampedArray(2 * 3 * 4), 2, 3), { ...NONE, brightness: 20 })
    expect([toned.width, toned.height]).toEqual([2, 3])
  })
})
