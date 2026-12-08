import type { Pixels } from '../pixels'
import { hex, luma, type RGB } from '../colour'
import { levels } from './shared'

/** A near-Gaussian blur of the colour channels: a box blur run twice each way. */
function soften(src: Uint8ClampedArray, w: number, h: number, radius: number): Float32Array {
  const a = Float32Array.from(src)
  if (radius < 1) return a
  const b = new Float32Array(a.length)
  const span = radius * 2 + 1
  const horizontal = (from: Float32Array, to: Float32Array) => {
    for (let y = 0; y < h; y++) {
      const row = y * w * 4
      for (let ch = 0; ch < 3; ch++) {
        let sum = 0
        for (let p = -radius; p <= radius; p++) sum += from[row + Math.min(w - 1, Math.max(0, p)) * 4 + ch]!
        for (let x = 0; x < w; x++) {
          to[row + x * 4 + ch] = sum / span
          const add = Math.min(w - 1, x + radius + 1)
          const drop = Math.max(0, x - radius)
          sum += from[row + add * 4 + ch]! - from[row + drop * 4 + ch]!
        }
      }
    }
  }
  const vertical = (from: Float32Array, to: Float32Array) => {
    const stride = w * 4
    for (let x = 0; x < w; x++) {
      for (let ch = 0; ch < 3; ch++) {
        const col = x * 4 + ch
        let sum = 0
        for (let p = -radius; p <= radius; p++) sum += from[Math.min(h - 1, Math.max(0, p)) * stride + col]!
        for (let y = 0; y < h; y++) {
          to[y * stride + col] = sum / span
          const add = Math.min(h - 1, y + radius + 1)
          const drop = Math.max(0, y - radius)
          sum += from[add * stride + col]! - from[drop * stride + col]!
        }
      }
    }
  }
  horizontal(a, b)
  vertical(b, a)
  horizontal(a, b)
  vertical(b, a)
  return a
}

/** The eye tells greens apart best, so a spread in green counts for a little more. */
const GREEN_WEIGHT = 1.2

/** A palette of `count` colours from the picture itself, by median cut. */
function medianCut(px: Float32Array, alpha: Uint8ClampedArray, count: number): RGB[] {
  const samples: number[][] = []
  const total = px.length / 4
  const stride = Math.max(1, Math.floor(total / 40_000))
  for (let p = 0; p < total; p += stride) {
    if (alpha[p * 4 + 3]! < 128) continue
    samples.push([px[p * 4]!, px[p * 4 + 1]!, px[p * 4 + 2]!])
  }
  if (!samples.length) return [[0, 0, 0]]
  let boxes: number[][][] = [samples]
  while (boxes.length < count) {
    // Split the box with the widest spread of any channel, at its median.
    let pick = -1
    let pickCh = 0
    let pickRange = 0
    boxes.forEach((box, i) => {
      if (box.length < 2) return
      for (let ch = 0; ch < 3; ch++) {
        let lo = Infinity
        let hi = -Infinity
        for (const s of box) {
          lo = Math.min(lo, s[ch]!)
          hi = Math.max(hi, s[ch]!)
        }
        // Weighted by how many pixels it holds, so big areas get their own colours.
        const range = (hi - lo) * Math.sqrt(box.length) * (ch === 1 ? GREEN_WEIGHT : 1)
        if (range > pickRange) {
          pickRange = range
          pick = i
          pickCh = ch
        }
      }
    })
    if (pick < 0) break
    const box = boxes[pick]!.sort((a, b) => a[pickCh]! - b[pickCh]!)
    const mid = box.length >> 1
    boxes = [...boxes.slice(0, pick), box.slice(0, mid), box.slice(mid), ...boxes.slice(pick + 1)]
  }
  return boxes.map((box) => {
    const s = [0, 0, 0]
    for (const v of box) for (let ch = 0; ch < 3; ch++) s[ch] = s[ch]! + v[ch]!
    return s.map(v => v / box.length) as RGB
  })
}

/** Screenprint inks for Pop, darkest to lightest. */
const POP_INKS: RGB[] = ['#1b1f4b', '#7b1e5a', '#e2304f', '#f26b2a', '#f7b733', '#fbe7a1'].map(hex)

/**
 * Pop art: the picture's own colours ranked by how light they are, each given a bold ink in
 * the same order, so the shapes stay and the colour becomes graphic whatever the photo was.
 */
function popPalette(palette: RGB[]): RGB[] {
  const order = palette.map((c, i) => ({ i, l: luma(...c) })).sort((a, b) => a.l - b.l)
  const inks = POP_INKS
  const out: RGB[] = new Array(palette.length)
  order.forEach((o, rank) => {
    const t = order.length > 1 ? rank / (order.length - 1) : 0.5
    out[o.i] = inks[Math.round(t * (inks.length - 1))]!
  })
  return out
}

export function posterize(image: Pixels, count: number, style: string): Uint8ClampedArray {
  const { width: w, height: h, data } = image
  // A soft blur first, so each colour is a clean shape rather than speckles. The radius follows
  // the picture's own size, so the smaller preview and the file get the same blur.
  const smooth = soften(data, w, h, Math.round(Math.max(w, h) / 900 * 1.5))
  const out = new Uint8ClampedArray(data.length)
  const level = levels(data)

  if (style === 'mono') {
    const n = Math.max(2, count) - 1
    for (let i = 0; i < data.length; i += 4) {
      const t = level(luma(smooth[i]!, smooth[i + 1]!, smooth[i + 2]!))
      const v = 18 + Math.round(t * n) * (220 / n)
      out[i] = out[i + 1] = out[i + 2] = v
      out[i + 3] = data[i + 3]!
    }
    return out
  }

  let palette = medianCut(smooth, data, Math.max(2, count))
  if (style === 'pop') palette = popPalette(palette)
  // Nearest palette colour for each pixel, remembered for each 5-bit colour.
  const memo = new Int16Array(32768).fill(-1)
  for (let i = 0; i < data.length; i += 4) {
    const r = smooth[i]!
    const g = smooth[i + 1]!
    const b = smooth[i + 2]!
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
    let best = memo[key]!
    if (best < 0) {
      let bestD = Infinity
      for (let p = 0; p < palette.length; p++) {
        const c = palette[p]!
        const d = (c[0] - r) ** 2 * 0.3 + (c[1] - g) ** 2 * 0.59 + (c[2] - b) ** 2 * 0.11
        if (d < bestD) {
          bestD = d
          best = p
        }
      }
      memo[key] = best
    }
    const c = palette[best]!
    out[i] = c[0]
    out[i + 1] = c[1]
    out[i + 2] = c[2]
    out[i + 3] = data[i + 3]!
  }
  return out
}
