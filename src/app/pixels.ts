import type { FilterPreset } from '@/constants/image'
import { luma } from './colour'

/**
 * Light and colour edits, done in plain typed-array loops. The same code draws the live
 * preview on screen and prepares the pixels for the encoder, so what you see is what you get.
 */

export interface Tone {
  brightness: number
  contrast: number
  saturation: number
  sharpness: number
  filter: FilterPreset
}

export interface Pixels {
  data: Uint8ClampedArray<ArrayBufferLike>
  width: number
  height: number
}

interface ToneParams {
  brightness: number
  contrast: number
  saturation: number
  tint: [number, number, number]
  sepia: boolean
}

/** A look is a starting point: its changes add to the sliders. */
function params(tone: Tone): ToneParams {
  const p: ToneParams = {
    brightness: tone.brightness,
    contrast: tone.contrast,
    saturation: tone.saturation,
    tint: [0, 0, 0],
    sepia: false
  }
  switch (tone.filter) {
    case 'grayscale':
      p.saturation = -100
      break
    case 'sepia':
      p.saturation = -100
      p.sepia = true
      break
    case 'vintage':
      p.saturation -= 20
      p.contrast -= 15
      p.tint = [24, 12, -4]
      break
    case 'cool':
      p.tint = [-10, 0, 18]
      break
    case 'warm':
      p.tint = [20, 8, -12]
      break
    case 'dramatic':
      p.saturation = -100
      p.contrast += 45
      break
    case 'fade':
      p.contrast -= 25
      p.brightness += 10
      break
    case 'vivid':
      p.saturation += 30
      p.contrast += 15
      break
  }
  p.saturation = Math.max(-100, Math.min(100, p.saturation))
  p.contrast = Math.max(-100, Math.min(100, p.contrast))
  return p
}

export function hasTone(tone: Tone): boolean {
  return tone.brightness !== 0 || tone.contrast !== 0 || tone.saturation !== 0 ||
    tone.sharpness !== 0 || tone.filter !== 'none'
}

/** Returns new pixels with the edits applied, or the same object when there is nothing to do. */
export function applyTone<T extends Pixels>(image: T, tone: Tone): T {
  if (!hasTone(tone)) return image
  const p = params(tone)
  const src = image.data
  const out = new Uint8ClampedArray(src.length)

  // Brightness then contrast, as one lookup table shared by the three channels.
  const lut = new Float32Array(256)
  const c = p.contrast * 1.275
  const factor = (259 * (c + 255)) / (255 * (259 - c))
  const lift = p.brightness * 0.9
  for (let v = 0; v < 256; v++) lut[v] = factor * (v + lift - 128) + 128

  const sat = 1 + p.saturation / 100
  const [tr, tg, tb] = p.tint
  const plain = sat === 1 && !p.sepia && !tr && !tg && !tb

  for (let i = 0; i < src.length; i += 4) {
    let r = lut[src[i]!]!
    let g = lut[src[i + 1]!]!
    let b = lut[src[i + 2]!]!
    if (!plain) {
      const l = luma(r, g, b)
      r = l + (r - l) * sat
      g = l + (g - l) * sat
      b = l + (b - l) * sat
      if (p.sepia) {
        const sr = 0.393 * r + 0.769 * g + 0.189 * b
        const sg = 0.349 * r + 0.686 * g + 0.168 * b
        const sb = 0.272 * r + 0.534 * g + 0.131 * b
        r = sr
        g = sg
        b = sb
      }
      r += tr
      g += tg
      b += tb
    }
    out[i] = r
    out[i + 1] = g
    out[i + 2] = b
    out[i + 3] = src[i + 3]!
  }

  // Width and height spelled out: on an ImageData they are getters, which a spread drops.
  const result = { ...image, data: out, width: image.width, height: image.height }
  if (tone.sharpness > 0) sharpen(result, tone.sharpness / 100)
  return result
}

/** Unsharp mask with a 3×3 box blur, in place. */
function sharpen(image: Pixels, amount: number) {
  const { width: w, height: h, data } = image
  if (w < 3 || h < 3) return
  const copy = data.slice()
  const k = amount * 1.6
  for (let y = 1; y < h - 1; y++) {
    const row = y * w
    for (let x = 1; x < w - 1; x++) {
      const i = (row + x) * 4
      for (let ch = 0; ch < 3; ch++) {
        const o = i + ch
        const up = o - w * 4
        const down = o + w * 4
        const blur = (
          copy[up - 4]! + copy[up]! + copy[up + 4]! +
          copy[o - 4]! + copy[o]! + copy[o + 4]! +
          copy[down - 4]! + copy[down]! + copy[down + 4]!
        ) / 9
        data[o] = copy[o]! + (copy[o]! - blur) * k
      }
    }
  }
}
