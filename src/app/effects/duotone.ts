import type { Pixels } from '../pixels'
import { fromOklab, hex, luma, toOklab, type Lab } from '../colour'
import { levels } from './shared'

const DUOTONES: Record<string, [string, string]> = {
  ink: ['#15151c', '#f3eee2'],
  blueprint: ['#0a2b66', '#dcebff'],
  rose: ['#3b0d2f', '#ffd3bd'],
  lime: ['#0e2617', '#dcfb7c']
}

export function duotone(image: Pixels, strength: number, style: string): Uint8ClampedArray {
  const [dark, light] = (DUOTONES[style] ?? DUOTONES.ink!).map(c => toOklab(hex(c))) as [Lab, Lab]
  // A gradient map, mixed in a perceptual space so the middle tones stay rich.
  const map = new Uint8ClampedArray(256 * 3)
  for (let i = 0; i < 256; i++) {
    const t = i / 255
    const c = fromOklab([0, 1, 2].map(k => dark[k]! + (light[k]! - dark[k]!) * t) as Lab)
    map[i * 3] = c[0]
    map[i * 3 + 1] = c[1]
    map[i * 3 + 2] = c[2]
  }
  const src = image.data
  const level = levels(src)
  const out = new Uint8ClampedArray(src.length)
  for (let i = 0; i < src.length; i += 4) {
    const t = Math.round(level(luma(src[i]!, src[i + 1]!, src[i + 2]!)) * 255) * 3
    for (let ch = 0; ch < 3; ch++) out[i + ch] = src[i + ch]! + (map[t + ch]! - src[i + ch]!) * strength
    out[i + 3] = src[i + 3]!
  }
  return out
}
