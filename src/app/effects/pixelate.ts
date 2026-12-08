import type { Pixels } from '../pixels'
import { clamp01 } from '../colour'
import { cells } from './shared'

export function pixelate(image: Pixels, size: number, style: string): Uint8ClampedArray {
  const { width: w, height: h } = image
  const g = cells(image, Math.max(1, Math.round(size)))
  const out = new Uint8ClampedArray(w * h * 4)
  const cell = g.cell
  // LED: a lit dot in each cell on a dark board. Mosaic: square tiles with a thin grout line.
  const led = style === 'round'
  const mosaic = style === 'mosaic' && cell >= 4
  const radius = cell * 0.42
  const grout = Math.max(1, Math.round(cell * 0.08))
  for (let y = 0; y < h; y++) {
    const cy = Math.min(g.rows - 1, Math.floor(y / cell))
    const fy = y - cy * cell + 0.5
    for (let x = 0; x < w; x++) {
      const cx = Math.min(g.cols - 1, Math.floor(x / cell))
      const k = (cy * g.cols + cx) * 4
      const i = (y * w + x) * 4
      let r = g.rgba[k]!
      let gg = g.rgba[k + 1]!
      let b = g.rgba[k + 2]!
      let a = g.rgba[k + 3]!
      if (led) {
        const dx = x - cx * cell + 0.5 - cell / 2
        const dy = fy - cell / 2
        const on = clamp01(radius - Math.sqrt(dx * dx + dy * dy) + 0.5)
        r = 10 + (r - 10) * on
        gg = 11 + (gg - 11) * on
        b = 10 + (b - 10) * on
        a = 255 - (255 - a) * on
      } else if (mosaic) {
        const fx = x - cx * cell
        if (fx < grout || fy - 0.5 < grout) {
          r *= 0.55
          gg *= 0.55
          b *= 0.55
        } else if (fx < grout * 2 || fy - 0.5 < grout * 2) {
          // A soft light edge on the tile, as if it were glazed.
          r = r + (255 - r) * 0.12
          gg = gg + (255 - gg) * 0.12
          b = b + (255 - b) * 0.12
        }
      }
      out[i] = r
      out[i + 1] = gg
      out[i + 2] = b
      out[i + 3] = a
    }
  }
  return out
}
