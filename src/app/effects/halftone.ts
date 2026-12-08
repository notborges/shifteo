import type { Pixels } from '../pixels'
import { clamp01, hex, luma, type RGB } from '../colour'
import { cells, levels } from './shared'

interface Ink {
  colour: RGB
  /** Screen angle in degrees */
  angle: number
  /** How far this plate sits out of register, as a fraction of the screen */
  shift: [number, number]
}

const HALFTONE_LOOKS: Record<string, { paper: RGB; inks: Ink[] }> = {
  mono: {
    paper: hex('#f4f0e6'),
    inks: [{ colour: hex('#161616'), angle: 45, shift: [0, 0] }]
  },
  // Process inks at the classic screen angles: the rosettes come from their meeting.
  cmyk: {
    paper: hex('#f6f2ea'),
    inks: [
      { colour: hex('#00a0e3'), angle: 15, shift: [0.12, -0.06] },
      { colour: hex('#e5007d'), angle: 75, shift: [-0.08, 0.1] },
      { colour: hex('#ffe800'), angle: 0, shift: [0, 0] },
      { colour: hex('#1d1b1b'), angle: 45, shift: [0, 0] }
    ]
  },
  // Two drum colours, blue and fluorescent pink, each a little out of register.
  riso: {
    paper: hex('#f3efe5'),
    inks: [
      { colour: hex('#0078bf'), angle: 45, shift: [0.18, 0.1] },
      { colour: hex('#ff48b0'), angle: 75, shift: [-0.14, -0.08] }
    ]
  }
}

/**
 * The amounts of the colour inks that reproduce a colour (as light let through, 0–1 per
 * channel) on paper. Dots on turned screens overlap at random, so the light that comes back
 * is the product of what each ink lets through: 1 - amount × (1 - ink). That is solved here
 * for the real ink colours by a few Gauss–Newton steps (least squares when there are fewer
 * inks than channels), so a blue sky prints blue even though no real cyan is pure.
 */
function solveInks(target: number[], absorb: number[][], out: Float32Array, from: number) {
  const m = absorb.length
  const a = new Array<number>(m).fill(0.3)
  for (let iter = 0; iter < 6; iter++) {
    // Residuals and Jacobian, channel by channel.
    const JtJ = Array.from({ length: m }, () => new Array<number>(m).fill(0))
    const Jtr = new Array<number>(m).fill(0)
    for (let c = 0; c < 3; c++) {
      let model = 1
      for (let i = 0; i < m; i++) model *= 1 - a[i]! * absorb[i]![c]!
      const r = target[c]! - model
      const J = new Array<number>(m)
      for (let i = 0; i < m; i++) {
        const own = 1 - a[i]! * absorb[i]![c]!
        J[i] = own > 1e-6 ? (-absorb[i]![c]! * model) / own : 0
      }
      for (let i = 0; i < m; i++) {
        Jtr[i] = Jtr[i]! + J[i]! * r
        for (let j = 0; j < m; j++) JtJ[i]![j] = JtJ[i]![j]! + J[i]! * J[j]!
      }
    }
    // Damped a little, so a colour the inks can't reach still settles somewhere sensible.
    for (let i = 0; i < m; i++) JtJ[i]![i] = JtJ[i]![i]! + 1e-4
    const step = solve(JtJ, Jtr)
    for (let i = 0; i < m; i++) a[i] = clamp01(a[i]! + step[i]!)
  }
  for (let i = 0; i < m; i++) out[from + i] = a[i]!
}

/** Gaussian elimination for the small systems above. */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length
  const M = A.map((row, i) => [...row, b[i]!])
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r]![col]!) > Math.abs(M[pivot]![col]!)) pivot = r
    ;[M[col], M[pivot]] = [M[pivot]!, M[col]!]
    const p = M[col]![col]!
    if (Math.abs(p) < 1e-12) continue
    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const f = M[r]![col]! / p
      for (let c = col; c <= n; c++) M[r]![c] = M[r]![c]! - f * M[col]![c]!
    }
  }
  return M.map((row, i) => (Math.abs(row[i]!) < 1e-12 ? 0 : row[n]! / row[i]!))
}

/** How much of each ink a colour needs. CMYK puts black in the shadows only, as on press. */
function separate(style: string, r: number, g: number, b: number, look: { paper: RGB; inks: Ink[] }, out: Float32Array) {
  if (style === 'mono') {
    out[0] = 1 - luma(r, g, b) / 255
    return
  }
  const absorb = look.inks.map(i => i.colour.map(v => 1 - v / 255))
  const target = [r / look.paper[0], g / look.paper[1], b / look.paper[2]].map(clamp01)
  if (style === 'cmyk') {
    // Skeleton black: only where the colour is already dark, and the colour inks do the rest.
    const dark = 1 - Math.max(...target)
    const k = clamp01((dark - 0.4) / 0.6) ** 1.4 * 0.9
    const kAbsorb = absorb[3]!
    const left = target.map((t, c) => clamp01(t / (1 - k * kAbsorb[c]!)))
    solveInks(left, absorb.slice(0, 3), out, 0)
    out[3] = k
    return
  }
  // Riso prints read light and open: the paper shows through, and the two drums together
  // never lay down more than about one and a half coats, so shadows stay coloured, not black.
  solveInks(target.map(t => t ** 0.6), absorb, out, 0)
  const total = out[0]! + out[1]!
  if (total > 1.45) {
    out[0] = out[0]! * (1.45 / total)
    out[1] = out[1]! * (1.45 / total)
  }
}

/** One table per look (three at most, about 5 MB together), filled in as colours come up. */
const separations = new Map<string, { memo: Float32Array; known: Uint8Array }>()

/** Dot radius for an ink amount: true area for small dots, growing to fill the cell at 100%. */
function dotRadius(amount: number, period: number): number {
  if (amount <= 0) return 0
  const small = Math.PI / 4
  if (amount <= small) return period * Math.sqrt(amount / Math.PI)
  return period * (0.5 + (Math.SQRT1_2 - 0.5) * ((amount - small) / (1 - small)))
}

export function halftone(image: Pixels, size: number, style: string): Uint8ClampedArray {
  const { width: w, height: h, data } = image
  const look = HALFTONE_LOOKS[style] ?? HALFTONE_LOOKS.cmyk!
  const period = Math.max(3, size)
  const inks = look.inks
  const ni = inks.length

  // Ink amounts on a fine grid (a third of a dot), sampled smoothly at each dot's centre.
  const step = Math.max(1, Math.floor(period / 3))
  const g = cells(image, step)
  const level = levels(data)
  const plane = new Float32Array(g.cols * g.rows * ni)
  // Separations are remembered for each colour at 6 bits a channel, and kept between calls:
  // a colour always needs the same inks, and dragging a slider asks for the same ones again.
  let cache = separations.get(style)
  if (!cache) {
    cache = { memo: new Float32Array(262144 * ni), known: new Uint8Array(262144) }
    separations.set(style, cache)
  }
  const { memo, known } = cache
  for (let c = 0; c < g.cols * g.rows; c++) {
    const r = level(g.rgba[c * 4]!) * 255
    const gg = level(g.rgba[c * 4 + 1]!) * 255
    const b = level(g.rgba[c * 4 + 2]!) * 255
    const a = g.rgba[c * 4 + 3]! / 255
    const key = ((r >> 2) << 12) | ((gg >> 2) << 6) | (b >> 2)
    if (!known[key]) {
      separate(style, (r & ~3) + 2, (gg & ~3) + 2, (b & ~3) + 2, look, memo.subarray(key * ni, key * ni + ni))
      known[key] = 1
    }
    for (let k = 0; k < ni; k++) plane[c * ni + k] = memo[key * ni + k]! * a
  }
  const sample = (x: number, y: number, k: number) => {
    const gx = Math.max(0, Math.min(g.cols - 1.001, x / step - 0.5))
    const gy = Math.max(0, Math.min(g.rows - 1.001, y / step - 0.5))
    const x0 = Math.floor(gx)
    const y0 = Math.floor(gy)
    const fx = gx - x0
    const fy = gy - y0
    const x1 = Math.min(g.cols - 1, x0 + 1)
    const y1 = Math.min(g.rows - 1, y0 + 1)
    const p00 = plane[(y0 * g.cols + x0) * ni + k]!
    const p10 = plane[(y0 * g.cols + x1) * ni + k]!
    const p01 = plane[(y1 * g.cols + x0) * ni + k]!
    const p11 = plane[(y1 * g.cols + x1) * ni + k]!
    return (p00 * (1 - fx) + p10 * fx) * (1 - fy) + (p01 * (1 - fx) + p11 * fx) * fy
  }

  // Printed plate by plate. Each dot's size is worked out once, at its centre, and only the
  // pixels it can reach are touched: far fewer steps than asking every pixel about every ink.
  const out = new Uint8ClampedArray(w * h * 4)
  const paper = look.paper
  for (let i = 0; i < w * h; i++) {
    out[i * 4] = paper[0]
    out[i * 4 + 1] = paper[1]
    out[i * 4 + 2] = paper[2]
    out[i * 4 + 3] = data[i * 4 + 3]!
  }
  const cover = new Uint8Array(w * h)
  const reach = Math.ceil(Math.hypot(w, h) / period / 2) + 2
  for (let k = 0; k < ni; k++) {
    cover.fill(0)
    const cos = Math.cos((inks[k]!.angle * Math.PI) / 180)
    const sin = Math.sin((inks[k]!.angle * Math.PI) / 180)
    const ox = w / 2 + inks[k]!.shift[0] * period
    const oy = h / 2 + inks[k]!.shift[1] * period
    for (let iv = -reach; iv <= reach; iv++) {
      for (let iu = -reach; iu <= reach; iu++) {
        const cx = ox + (iu * cos - iv * sin) * period
        const cy = oy + (iu * sin + iv * cos) * period
        if (cx < -period || cy < -period || cx > w + period || cy > h + period) continue
        const radius = dotRadius(sample(cx, cy, k), period)
        if (radius <= 0.05) continue
        const x0 = Math.max(0, Math.floor(cx - radius - 1))
        const x1 = Math.min(w - 1, Math.ceil(cx + radius + 1))
        const y0 = Math.max(0, Math.floor(cy - radius - 1))
        const y1 = Math.min(h - 1, Math.ceil(cy + radius + 1))
        for (let y = y0; y <= y1; y++) {
          const dy = y + 0.5 - cy
          const row = y * w
          for (let x = x0; x <= x1; x++) {
            const dx = x + 0.5 - cx
            // Anti-aliased edge, one pixel wide. Neighbouring dots that touch keep the darker.
            const c = radius - Math.sqrt(dx * dx + dy * dy) + 0.5
            if (c <= 0) continue
            const v = c >= 1 ? 255 : (c * 255) | 0
            if (v > cover[row + x]!) cover[row + x] = v
          }
        }
      }
    }
    // Lay the plate down: each ink filters the light coming back from what is under it.
    const f = inks[k]!.colour
    const fr = 1 - f[0] / 255
    const fg = 1 - f[1] / 255
    const fb = 1 - f[2] / 255
    for (let i = 0; i < w * h; i++) {
      const c = cover[i]!
      if (!c) continue
      const a = c / 255
      const o = i * 4
      out[o] = out[o]! * (1 - a * fr)
      out[o + 1] = out[o + 1]! * (1 - a * fg)
      out[o + 2] = out[o + 2]! * (1 - a * fb)
    }
  }
  return out
}
