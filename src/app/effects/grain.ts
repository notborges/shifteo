import type { Pixels } from '../pixels'
import { luma } from '../colour'

/** The same noise for the same file pixel every time, so the preview and the file agree. */
function hash(x: number, y: number): number {
  let n = (x * 374761393 + y * 668265263) | 0
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) & 0xffff) / 0xffff - 0.5
}

/** Smooth noise with clumps about `size` file pixels across. */
function valueNoise(x: number, y: number, size: number): number {
  const gx = x / size
  const gy = y / size
  const x0 = Math.floor(gx)
  const y0 = Math.floor(gy)
  let fx = gx - x0
  let fy = gy - y0
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  const a = hash(x0, y0)
  const b = hash(x0 + 1, y0)
  const c = hash(x0, y0 + 1)
  const d = hash(x0 + 1, y0 + 1)
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy
}

export function grain(image: Pixels, amount: number, coarse: boolean, scale: number): Uint8ClampedArray {
  const { width: w, height: h, data } = image
  const out = new Uint8ClampedArray(data.length)
  const k = amount * (coarse ? 120 : 95)
  for (let y = 0; y < h; y++) {
    const fy = y / scale
    for (let x = 0; x < w; x++) {
      const fx = x / scale
      const i = (y * w + x) * 4
      // Two sizes of grain together, like silver crystals, never a grid of single pixels.
      const n = coarse
        ? valueNoise(fx, fy, 2.6) * 1.1 + valueNoise(fx + 91, fy + 37, 1.3) * 0.6
        : hash(Math.floor(fx), Math.floor(fy)) * 0.55 + valueNoise(fx, fy, 1.6) * 0.75
      const l = luma(data[i]!, data[i + 1]!, data[i + 2]!) / 255
      // Film grain shows most in the middle tones and hardly at all in clean whites.
      const v = n * k * (0.25 + 3 * l * (1 - l))
      out[i] = data[i]! + v
      out[i + 1] = data[i + 1]! + v
      out[i + 2] = data[i + 2]! + v
      out[i + 3] = data[i + 3]!
    }
  }
  return out
}
