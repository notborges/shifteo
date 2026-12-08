import type { Pixels } from '../pixels'
import { pixelate } from './pixelate'
import { dither } from './dither'
import { ascii } from './ascii'
import { halftone } from './halftone'
import { posterize } from './posterize'
import { duotone } from './duotone'
import { grain } from './grain'

/*
 * Effects that turn a picture into something else: pixels, dots, characters, a few inks.
 * They run after the light and colour edits, on the finished size. Every size here is in
 * pixels of the file, so the live preview (drawn smaller) passes `scale`, the screen pixels
 * per file pixel, and draws the same thing the file will hold.
 *
 * Most start by setting the picture's black and white points, as a printer would, so the
 * effect has the whole range to work with instead of a flat grey middle.
 */

export type EffectKind = 'none' | 'pixelate' | 'dither' | 'ascii' | 'halftone' | 'posterize' | 'duotone' | 'grain'

export interface Effect {
  kind: EffectKind
  /** The one number each effect has: a cell size, a level count or a strength */
  size: number
  /** The one choice each effect has: a palette, a pattern or a style */
  style: string
}

export interface EffectSpec {
  kind: Exclude<EffectKind, 'none'>
  label: string
  /** What the number means, as a label for its slider */
  sizeLabel: string
  min: number
  max: number
  unit: string
  size: number
  styles: { id: string; label: string }[]
  style: string
}

export const EFFECTS: EffectSpec[] = [
  { kind: 'pixelate', label: 'Pixelate', sizeLabel: 'Block', min: 2, max: 96, unit: 'px', size: 16, styles: [{ id: 'square', label: 'Square' }, { id: 'round', label: 'LED' }, { id: 'mosaic', label: 'Mosaic' }], style: 'square' },
  { kind: 'dither', label: 'Dither', sizeLabel: 'Dot', min: 1, max: 12, unit: 'px', size: 2, styles: [{ id: 'bit', label: '1-bit' }, { id: 'pattern', label: 'Pattern' }, { id: 'handheld', label: 'Handheld' }, { id: 'sunset', label: 'Sunset' }, { id: 'colour', label: 'Colour' }], style: 'bit' },
  { kind: 'ascii', label: 'ASCII', sizeLabel: 'Character', min: 4, max: 32, unit: 'px', size: 12, styles: [{ id: 'terminal', label: 'Terminal' }, { id: 'mono', label: 'Mono' }, { id: 'paper', label: 'Paper' }, { id: 'colour', label: 'Colour' }], style: 'terminal' },
  { kind: 'halftone', label: 'Halftone', sizeLabel: 'Screen', min: 3, max: 48, unit: 'px', size: 8, styles: [{ id: 'mono', label: 'Mono' }, { id: 'cmyk', label: 'CMYK' }, { id: 'riso', label: 'Riso' }], style: 'cmyk' },
  { kind: 'posterize', label: 'Posterize', sizeLabel: 'Colours', min: 2, max: 8, unit: '', size: 5, styles: [{ id: 'colour', label: 'Photo' }, { id: 'pop', label: 'Pop' }, { id: 'mono', label: 'Mono' }], style: 'colour' },
  { kind: 'duotone', label: 'Duotone', sizeLabel: 'Strength', min: 10, max: 100, unit: '%', size: 100, styles: [{ id: 'ink', label: 'Ink' }, { id: 'blueprint', label: 'Blueprint' }, { id: 'rose', label: 'Rose' }, { id: 'lime', label: 'Lime' }], style: 'ink' },
  { kind: 'grain', label: 'Grain', sizeLabel: 'Amount', min: 5, max: 100, unit: '%', size: 40, styles: [{ id: 'fine', label: 'Fine' }, { id: 'coarse', label: 'Coarse' }], style: 'fine' }
]

export const NO_EFFECT: Effect = { kind: 'none', size: 0, style: '' }

export function specOf(kind: EffectKind): EffectSpec | undefined {
  return EFFECTS.find(e => e.kind === kind)
}

export function effectFor(kind: EffectKind): Effect {
  const spec = specOf(kind)
  return spec ? { kind, size: spec.size, style: spec.style } : NO_EFFECT
}

/** Keeps a saved or typed effect inside what each effect can do. */
export function normalizeEffect(e: Partial<Effect> | null | undefined): Effect {
  const spec = e?.kind ? specOf(e.kind) : undefined
  if (!spec) return NO_EFFECT
  const size = Math.max(spec.min, Math.min(spec.max, Math.round(Number(e?.size) || spec.size)))
  const style = spec.styles.some(s => s.id === e?.style) ? e!.style! : spec.style
  return { kind: spec.kind, size, style }
}

/** Returns new pixels with the effect drawn, or the same object for no effect. */
export function applyEffect<T extends Pixels>(image: T, effect: Effect, scale = 1): T {
  const data = draw(image, effect, scale)
  // Width and height spelled out: on an ImageData they are getters, which a spread drops.
  return data ? { ...image, data, width: image.width, height: image.height } : image
}

function draw(image: Pixels, effect: Effect, scale: number): Uint8ClampedArray | null {
  switch (effect.kind) {
    case 'pixelate': return pixelate(image, effect.size * scale, effect.style)
    case 'dither': return dither(image, effect.size * scale, effect.style)
    case 'ascii': return ascii(image, effect.size * scale, effect.style)
    case 'halftone': return halftone(image, effect.size * scale, effect.style)
    case 'posterize': return posterize(image, effect.size, effect.style)
    case 'duotone': return duotone(image, effect.size / 100, effect.style)
    case 'grain': return grain(image, effect.size / 100, effect.style === 'coarse', scale)
    default: return null
  }
}
