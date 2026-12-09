import { describe, expect, it } from 'vitest'
import { applyTone, type Tone } from './pixels'

const NONE: Tone = { brightness: 0, contrast: 0, saturation: 0, sharpness: 0, filter: 'none' }

describe('applyTone', () => {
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
