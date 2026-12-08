import type { Pixels } from '../pixels'
import { hex, luma, type RGB } from '../colour'
import { cells, fromCells, levels, type Grid } from './shared'

const ONE_BIT: RGB[] = ['#141414', '#f3f0e7'].map(hex)

/** Palettes ordered dark to light, so brightness maps straight onto them. */
const RAMPS: Record<string, RGB[]> = {
  bit: ONE_BIT,
  pattern: ONE_BIT,
  // The four greens of an old handheld's screen.
  handheld: ['#0f380f', '#306230', '#8bac0f', '#c4cf6a'].map(hex),
  sunset: ['#1d1135', '#5c2a6b', '#c0436c', '#f3895f', '#fde4a8'].map(hex)
}

/** A sixteen colour palette for full colour dithering: warm and cool, light and dark. */
const COLOUR16: RGB[] = [
  '#101018', '#f6f3ea', '#26315c', '#6a3b78', '#1f5c45', '#7a4a32', '#5a5a62', '#b9b6ae',
  '#e0473f', '#f39a3a', '#f5d64e', '#5fb34e', '#3a7fd6', '#93a6f2', '#ea7fb0', '#f3c4a0'
].map(hex)

/** 8×8 Bayer matrix, as thresholds from -0.5 to 0.5. */
const BAYER8 = (() => {
  const m = [0]
  let n = 1
  while (n < 8) {
    const next: number[] = new Array(n * 2 * n * 2)
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const v = m[y * n + x]! * 4
        next[y * 2 * n + x] = v
        next[y * 2 * n + x + n] = v + 2
        next[(y + n) * 2 * n + x] = v + 3
        next[(y + n) * 2 * n + x + n] = v + 1
      }
    }
    m.length = 0
    m.push(...next)
    n *= 2
  }
  return Float32Array.from(m, v => (v + 0.5) / 64 - 0.5)
})()

/** Where a cell's error goes: [dx, dy, share] for each neighbour still to come. */
type Kernel = [number, number, number][]

/** Atkinson passes on only three quarters of the error, for the sparse, crisp look of early computers. */
const ATKINSON: Kernel = [[1, 0, 1 / 8], [2, 0, 1 / 8], [-1, 1, 1 / 8], [0, 1, 1 / 8], [1, 1, 1 / 8], [0, 2, 1 / 8]]
const FLOYD_STEINBERG: Kernel = [[1, 0, 7 / 16], [-1, 1, 3 / 16], [0, 1, 5 / 16], [1, 1, 1 / 16]]

/**
 * Error diffusion over a grid holding `channels` values per cell. `pick` writes the value a
 * cell becomes into `chosen`, and the difference is passed on to the neighbours. Serpentine
 * runs every other row right to left, which keeps smooth ramps free of diagonal worms.
 */
function diffuse(
  g: Grid,
  work: Float32Array,
  channels: number,
  kernel: Kernel,
  serpentine: boolean,
  pick: (cell: number, value: Float32Array, chosen: Float32Array) => void
) {
  const value = new Float32Array(channels)
  const chosen = new Float32Array(channels)
  for (let y = 0; y < g.rows; y++) {
    const back = serpentine && (y & 1) === 1
    for (let i = 0; i < g.cols; i++) {
      const x = back ? g.cols - 1 - i : i
      const c = y * g.cols + x
      for (let ch = 0; ch < channels; ch++) value[ch] = work[c * channels + ch]!
      pick(c, value, chosen)
      for (const [dx, dy, share] of kernel) {
        const xx = x + (back ? -dx : dx)
        const yy = y + dy
        if (xx < 0 || xx >= g.cols || yy >= g.rows) continue
        const k = (yy * g.cols + xx) * channels
        for (let ch = 0; ch < channels; ch++) work[k + ch] = work[k + ch]! + (value[ch]! - chosen[ch]!) * share
      }
    }
  }
}

export function dither(image: Pixels, size: number, style: string): Uint8ClampedArray {
  const g = cells(image, Math.max(1, Math.round(size)))
  const n = g.cols * g.rows
  const out = new Uint8ClampedArray(n * 3)
  const level = levels(g.rgba)
  const put = (c: number, p: RGB) => {
    out[c * 3] = p[0]
    out[c * 3 + 1] = p[1]
    out[c * 3 + 2] = p[2]
  }

  if (style === 'colour') {
    const work = new Float32Array(n * 3)
    for (let c = 0; c < n * 3; c++) work[c] = level(g.rgba[(c / 3 | 0) * 4 + c % 3]!) * 255
    diffuse(g, work, 3, FLOYD_STEINBERG, true, (c, [r, gg, b], chosen) => {
      // Nearest by a weighted distance close to how different two colours look.
      let best = COLOUR16[0]!
      let bestD = Infinity
      for (const p of COLOUR16) {
        const rm = (p[0] + r!) / 2
        const dr = p[0] - r!
        const dg = p[1] - gg!
        const db = p[2] - b!
        const d = (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db
        if (d < bestD) {
          bestD = d
          best = p
        }
      }
      put(c, best)
      chosen.set(best)
    })
    return fromCells(image, g, out)
  }

  const ramp = RAMPS[style] ?? ONE_BIT
  const steps = ramp.length - 1
  // Brightness, with the black and white points set, in the ramp's own units (0 to steps).
  const work = new Float32Array(n)
  for (let c = 0; c < n; c++) work[c] = level(luma(g.rgba[c * 4]!, g.rgba[c * 4 + 1]!, g.rgba[c * 4 + 2]!)) * steps
  const nearest = (v: number) => Math.max(0, Math.min(steps, Math.round(v)))

  if (style === 'pattern') {
    for (let y = 0; y < g.rows; y++) {
      for (let x = 0; x < g.cols; x++) {
        const c = y * g.cols + x
        put(c, ramp[nearest(work[c]! + BAYER8[(y & 7) * 8 + (x & 7)]!)]!)
      }
    }
    return fromCells(image, g, out)
  }

  const atkinson = style === 'bit' || style === 'handheld'
  diffuse(g, work, 1, atkinson ? ATKINSON : FLOYD_STEINBERG, !atkinson, (c, value, chosen) => {
    const q = nearest(value[0]!)
    put(c, ramp[q]!)
    chosen[0] = q
  })
  return fromCells(image, g, out)
}
