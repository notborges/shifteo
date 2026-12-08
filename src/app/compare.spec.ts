import { describe, expect, it } from 'vitest'
import { isWhole, resultRegion } from './compare'

const WHOLE = { x: 0, y: 0, width: 1, height: 1 }
const LEFT_HALF = { x: 0, y: 0, width: 0.5, height: 1 }
const plain = { rotation: 0 as const, flipH: false, flipV: false }
const size = (width: number, height: number) => ({ width, height })

describe('resultRegion', () => {
  it('is the kept part when nothing is turned or stretched', () => {
    expect(resultRegion(plain, LEFT_HALF, size(400, 300), size(400, 300), null)).toEqual(LEFT_HALF)
  })

  it('sits over the mirrored place when mirrored', () => {
    const r = resultRegion({ ...plain, flipH: true }, LEFT_HALF, size(400, 300), size(400, 300), null)
    expect(r.x).toBeCloseTo(0.5)
  })

  it('treats half a turn as a mirror both ways', () => {
    const kept = { x: 0, y: 0, width: 0.5, height: 0.5 }
    const r = resultRegion({ ...plain, rotation: 180 }, kept, size(400, 300), size(400, 300), null)
    expect([r.x, r.y]).toEqual([0.5, 0.5])
  })

  it('centres a quarter-turned picture in the frame', () => {
    // A 400×300 original turned is 300×400; fitted in the 400×300 frame it is 225 wide.
    const r = resultRegion({ ...plain, rotation: 90 }, WHOLE, size(300, 400), size(400, 300), null)
    expect(r.width).toBeCloseTo(225 / 400)
    expect(r.height).toBeCloseTo(1)
    expect(r.x).toBeCloseTo((1 - 225 / 400) / 2)
  })

  it('keeps a stretched result its own shape, centred, so the squeeze shows', () => {
    const r = resultRegion(plain, WHOLE, size(400, 400), size(400, 400), size(200, 100))
    expect(r).toEqual({ x: 0, y: 0.25, width: 1, height: 0.5 })
  })
})

describe('isWhole', () => {
  it('allows for rounding', () => {
    expect(isWhole({ x: 0.0001, y: 0, width: 0.9999, height: 1 })).toBe(true)
    expect(isWhole(LEFT_HALF)).toBe(false)
  })
})
