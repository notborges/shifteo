import type { Pixels } from '../pixels'
import { LIN, clamp01, luma, toSrgb } from '../colour'

/**
 * The picture's black and white points: the darkest and lightest half percent of it are let
 * go, and the rest is stretched to fill the range. Every tonal effect starts from this.
 */
export function levels(data: ArrayLike<number>): (l: number) => number {
  const hist = new Uint32Array(256)
  let n = 0
  const step = Math.max(4, Math.floor(data.length / 4 / 200_000)) * 4
  for (let i = 0; i < data.length; i += step) {
    if (data[i + 3]! < 16) continue
    hist[Math.round(luma(data[i]!, data[i + 1]!, data[i + 2]!))]!++
    n++
  }
  if (!n) return l => l / 255
  const cut = n * 0.005
  let lo = 0
  let hi = 255
  for (let acc = 0; lo < 255 && (acc += hist[lo]!) <= cut; lo++);
  for (let acc = 0; hi > 0 && (acc += hist[hi]!) <= cut; hi--);
  // A picture that is nearly flat is left nearly as it is, rather than blown into noise.
  if (hi - lo < 48) {
    const mid = (hi + lo) / 2
    lo = Math.max(0, mid - 24)
    hi = Math.min(255, mid + 24)
  }
  const span = hi - lo
  return l => clamp01((l - lo) / span)
}

export interface Grid {
  cols: number
  rows: number
  cell: number
  /** r, g, b, a per cell, 0–255 sRGB (averaged in linear light) */
  rgba: Float32Array
}

/** The average colour of each cell of a grid, averaged in linear light so darks don't win. */
export function cells(image: Pixels, size: number): Grid {
  const { width: w, height: h, data } = image
  const cell = Math.max(1, size)
  const cols = Math.ceil(w / cell)
  const rows = Math.ceil(h / cell)
  const sum = new Float64Array(cols * rows * 5)
  for (let y = 0; y < h; y++) {
    const row = Math.min(rows - 1, Math.floor(y / cell)) * cols
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const c = (row + Math.min(cols - 1, Math.floor(x / cell))) * 5
      const a = data[i + 3]!
      // Weighted by alpha, so transparent pixels don't drag colours to black.
      sum[c] = sum[c]! + LIN[data[i]!]! * a
      sum[c + 1] = sum[c + 1]! + LIN[data[i + 1]!]! * a
      sum[c + 2] = sum[c + 2]! + LIN[data[i + 2]!]! * a
      sum[c + 3] = sum[c + 3]! + a
      sum[c + 4] = sum[c + 4]! + 1
    }
  }
  const rgba = new Float32Array(cols * rows * 4)
  for (let c = 0; c < cols * rows; c++) {
    const a = sum[c * 5 + 3]!
    const n = sum[c * 5 + 4]!
    rgba[c * 4] = a ? toSrgb(sum[c * 5]! / a) : 0
    rgba[c * 4 + 1] = a ? toSrgb(sum[c * 5 + 1]! / a) : 0
    rgba[c * 4 + 2] = a ? toSrgb(sum[c * 5 + 2]! / a) : 0
    rgba[c * 4 + 3] = n ? a / n : 0
  }
  return { cols, rows, cell, rgba }
}

/** Draws each pixel from its cell's value, keeping the picture's own alpha. */
export function fromCells(image: Pixels, g: { cols: number; rows: number; cell: number }, colour: Uint8ClampedArray): Uint8ClampedArray {
  const { width: w, height: h, data } = image
  const out = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    const row = Math.min(g.rows - 1, Math.floor(y / g.cell)) * g.cols
    for (let x = 0; x < w; x++) {
      const c = (row + Math.min(g.cols - 1, Math.floor(x / g.cell))) * 3
      const i = (y * w + x) * 4
      out[i] = colour[c]!
      out[i + 1] = colour[c + 1]!
      out[i + 2] = colour[c + 2]!
      out[i + 3] = data[i + 3]!
    }
  }
  return out
}

export function canvas(w: number, h: number): OffscreenCanvasRenderingContext2D {
  return new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!
}
