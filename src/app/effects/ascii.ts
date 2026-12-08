import type { Pixels } from '../pixels'
import { hex, luma, type RGB } from '../colour'
import { canvas, levels } from './shared'

const FONT = '"SF Mono", ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace'
/** A short set with clear steps between them; the order comes from measuring each one. */
const CHARS = ' .\'`-:;=+*xoX#%@'

interface GlyphSet {
  /** Character for each of 64 steps of ink, lightest first */
  byInk: string[]
  /** Font size and line height that make a cell the asked width */
  fontPx: number
  cellH: number
}

/** Measured sets by cell width and weight. Dragging the slider asks for many widths, so only the latest are kept. */
const glyphCache = new Map<string, GlyphSet>()
const GLYPH_CACHE_SIZE = 32

/** Measures how much ink each character really puts down in this font, at this size. */
function glyphs(cellW: number, weight: number): GlyphSet {
  const key = `${cellW.toFixed(2)}:${weight}`
  const hit = glyphCache.get(key)
  if (hit) return hit
  const probe = canvas(64, 64)
  probe.font = `${weight} 40px ${FONT}`
  const advance = probe.measureText('M').width || 24
  const fontPx = (cellW * 40) / advance
  const cellH = fontPx * 1.08
  // Measure at a fixed, comfortable size, so tiny cells still sort correctly.
  const mw = 48
  const mh = Math.round((48 * cellH) / cellW)
  const m = canvas(mw, mh)
  m.font = `${weight} ${(48 * fontPx) / cellW}px ${FONT}`
  m.textAlign = 'center'
  m.textBaseline = 'middle'
  m.fillStyle = '#000'
  const ink: { ch: string; v: number }[] = []
  for (const ch of CHARS) {
    m.clearRect(0, 0, mw, mh)
    m.fillText(ch, mw / 2, mh / 2)
    const px = m.getImageData(0, 0, mw, mh).data
    let s = 0
    for (let i = 3; i < px.length; i += 4) s += px[i]!
    ink.push({ ch, v: s / (255 * mw * mh) })
  }
  ink.sort((a, b) => a.v - b.v)
  const max = ink[ink.length - 1]!.v || 1
  const byInk: string[] = []
  for (let s = 0; s < 64; s++) {
    const t = s / 63
    let best = ink[0]!
    for (const g of ink) if (Math.abs(g.v / max - t) < Math.abs(best.v / max - t)) best = g
    byInk.push(best.ch)
  }
  const set = { byInk, fontPx, cellH }
  glyphCache.set(key, set)
  if (glyphCache.size > GLYPH_CACHE_SIZE) glyphCache.delete(glyphCache.keys().next().value!)
  return set
}

const ASCII_LOOKS: Record<string, { bg: string; ink: RGB; light: boolean; weight: number }> = {
  terminal: { bg: '#040b06', ink: hex('#7dff8a'), light: false, weight: 600 },
  mono: { bg: '#0b0b0c', ink: hex('#ecebe6'), light: false, weight: 500 },
  paper: { bg: '#f2eee4', ink: hex('#1b1a18'), light: true, weight: 500 },
  colour: { bg: '#08080a', ink: hex('#ffffff'), light: false, weight: 600 }
}

export function ascii(image: Pixels, size: number, style: string): Uint8ClampedArray {
  const { width: w, height: h, data } = image
  const look = ASCII_LOOKS[style] ?? ASCII_LOOKS.terminal!
  const cw = Math.max(3, size)
  const set = glyphs(cw, look.weight)
  const ch = set.cellH
  const cols = Math.ceil(w / cw)
  const rows = Math.ceil(h / ch)
  const level = levels(data)
  const ctx = canvas(w, h)
  ctx.fillStyle = look.bg
  ctx.fillRect(0, 0, w, h)
  ctx.font = `${look.weight} ${set.fontPx}px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const colour = style === 'colour'
  for (let r = 0; r < rows; r++) {
    const y0 = Math.floor(r * ch)
    const y1 = Math.min(h, Math.floor((r + 1) * ch))
    for (let c = 0; c < cols; c++) {
      const x0 = Math.floor(c * cw)
      const x1 = Math.min(w, Math.floor((c + 1) * cw))
      let sr = 0
      let sg = 0
      let sb = 0
      let sa = 0
      let n = 0
      const step = Math.max(1, Math.floor((x1 - x0) / 4))
      for (let y = y0; y < y1; y += step) {
        for (let x = x0; x < x1; x += step) {
          const i = (y * w + x) * 4
          const a = data[i + 3]!
          sr += data[i]! * a
          sg += data[i + 1]! * a
          sb += data[i + 2]! * a
          sa += a
          n++
        }
      }
      if (!sa) continue
      sr /= sa
      sg /= sa
      sb /= sa
      const coverage = sa / (n * 255)
      const t = level(luma(sr, sg, sb))
      // Light looks: dark parts get the most ink. Dark looks: light parts do.
      // Ink on paper reads heavier than light on a screen, so paper is eased off a little.
      const amount = (look.light ? (1 - t) ** 1.7 : t) * coverage
      const glyph = set.byInk[Math.round(amount * 63)]!
      if (glyph === ' ') continue
      if (colour) {
        // The character says how light the cell is; its colour is the cell's, made bright
        // enough to read on black.
        const k = Math.min(3, 235 / Math.max(1, sr, sg, sb))
        ctx.fillStyle = `rgb(${Math.min(255, sr * k)},${Math.min(255, sg * k)},${Math.min(255, sb * k)})`
      } else if (!look.light) {
        // A little of the light carried in the brightness too, like a phosphor screen.
        const f = 0.55 + 0.45 * t
        ctx.fillStyle = `rgb(${look.ink[0] * f},${look.ink[1] * f},${look.ink[2] * f})`
      } else {
        ctx.fillStyle = `rgb(${look.ink[0]},${look.ink[1]},${look.ink[2]})`
      }
      ctx.fillText(glyph, x0 + cw / 2, y0 + ch / 2)
    }
  }
  const out = ctx.getImageData(0, 0, w, h).data
  for (let i = 3; i < out.length; i += 4) out[i] = data[i]!
  return out
}
