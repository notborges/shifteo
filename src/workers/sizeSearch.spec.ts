import { describe, expect, it } from 'vitest'
import { findQuality } from './sizeSearch'

/** A size curve like a real encoder's: roughly exponential in quality, steeper near the top. */
const curve = (base: number) => (q: number) => Promise.resolve(Math.round(base * Math.exp(q / 22) + base * 0.2 * Math.max(0, q - 85)))

describe('findQuality', () => {
  it('finds the highest quality under the target', async () => {
    const sizeAt = curve(60_000)
    const target = 250_000
    let truth = 1
    for (let q = 1; q <= 100; q++) if ((await sizeAt(q)) <= target) truth = q
    const tried = new Map<number, number>()
    const q = await findQuality(sizeAt, target, 5, tried, [60])
    expect(q).toBeGreaterThanOrEqual(truth - 1)
    expect(q).toBeLessThanOrEqual(truth)
    expect(tried.size).toBeLessThanOrEqual(5)
  })

  it('starts from a good guess and refines', async () => {
    const sizeAt = curve(40_000)
    const q = await findQuality(sizeAt, 300_000, 4, new Map(), [40])
    expect(await sizeAt(q)).toBeLessThanOrEqual(300_000)
    expect(await sizeAt(q + 1)).toBeGreaterThan(300_000 * 0.97)
  })

  it('returns 1 when nothing fits', async () => {
    expect(await findQuality(() => Promise.resolve(10_000_000), 100_000, 4, new Map(), [60])).toBe(1)
  })

  it('returns 100 when everything fits', async () => {
    expect(await findQuality(() => Promise.resolve(1000), 100_000, 4, new Map(), [60])).toBe(100)
  })
})

describe('findQuality on a curve that flattens at low quality', () => {
  /** Like WebP: sizes barely drop below quality 20, then climb fast. */
  const webpLike = (q: number) => Promise.resolve(Math.round(140_000 + 3_000 * q + 40 * q * q))

  it('lands within two points of the best answer from a low start', async () => {
    let truth = 1
    for (let q = 1; q <= 100; q++) if ((await webpLike(q)) <= 250_000) truth = q
    const tried = new Map<number, number>([[5, await webpLike(5)]])
    const q = await findQuality(webpLike, 250_000, 4, tried, [30, 32])
    expect(truth - q).toBeLessThanOrEqual(2)
    expect(await webpLike(q)).toBeLessThanOrEqual(250_000)
  })
})

describe('findQuality ceiling', () => {
  it('never goes above the highest allowed quality', async () => {
    expect(await findQuality(() => Promise.resolve(1000), 100_000, 4, new Map(), [60], 92)).toBe(92)
  })
})
