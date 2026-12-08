import { isImageFormat, type ImageFormat } from '@/constants/image'
import { NO_EFFECT } from './effects'
import type { ImageConvertOpts } from '@/workers/types'
import type { CropFraction, FitMode, ImageEdits, OutputChoice, OutputSettings, WorkItem } from './types'

export interface FormatInfo {
  id: OutputChoice
  label: string
  /** Label short enough for a key cap */
  short: string
  hint: string
}

export const PRIMARY_FORMATS: FormatInfo[] = [
  { id: 'webp', label: 'WebP', short: 'WebP', hint: 'Small, and every browser and app opens it.' },
  { id: 'avif', label: 'AVIF', short: 'AVIF', hint: 'The smallest files. Takes a little longer to make.' },
  { id: 'jpeg', label: 'JPEG', short: 'JPEG', hint: 'For photos. Opens anywhere, even on old devices.' },
  { id: 'png', label: 'PNG', short: 'PNG', hint: 'Keeps every pixel and transparency. Large for photos.' },
  { id: 'jxl', label: 'JPEG XL', short: 'JPEG XL', hint: 'Very small, but few apps can open it yet.' },
  { id: 'original', label: 'Same as file', short: 'Same', hint: 'Keeps each file’s format and only makes it smaller.' }
]

export const OTHER_FORMATS: FormatInfo[] = [
  { id: 'tiff', label: 'TIFF', short: 'TIFF', hint: 'Uncompressed, for print and archives.' },
  { id: 'bmp', label: 'BMP', short: 'BMP', hint: 'An uncompressed bitmap, for old software.' },
  { id: 'ico', label: 'ICO', short: 'ICO', hint: 'For Windows icons and favicons.' }
]

export const ALL_FORMATS = [...PRIMARY_FORMATS, ...OTHER_FORMATS]

/** Names for every format a file can be in, including the two Shifteo reads but can't write. */
export const FORMAT_LABEL: Record<string, string> = {
  ...Object.fromEntries(ALL_FORMATS.filter(f => f.id !== 'original').map(f => [f.id, f.label])),
  heic: 'HEIC',
  svg: 'SVG'
}

export const FILE_EXTENSION: Record<ImageFormat, string> = {
  webp: 'webp',
  avif: 'avif',
  jpeg: 'jpg',
  png: 'png',
  jxl: 'jxl',
  tiff: 'tiff',
  bmp: 'bmp',
  ico: 'ico'
}

const LOSSLESS: ReadonlySet<ImageFormat> = new Set(['png', 'tiff', 'bmp', 'ico'])

/** Lossy formats that also have a lossless mode. */
export const LOSSLESS_CAPABLE: ReadonlySet<ImageFormat> = new Set(['webp', 'avif', 'jxl'])

export function isLossless(format: ImageFormat): boolean {
  return LOSSLESS.has(format)
}

export const SIZE_PRESETS: { label: string; width: number; height: number; fit: FitMode; hint: string }[] = [
  { label: '2560', width: 2560, height: 2560, fit: 'inside', hint: 'Longest side at most 2560 px' },
  { label: '1920', width: 1920, height: 1920, fit: 'inside', hint: 'Longest side at most 1920 px' },
  { label: '1280', width: 1280, height: 1280, fit: 'inside', hint: 'Longest side at most 1280 px' },
  { label: '1080²', width: 1080, height: 1080, fit: 'cover', hint: 'Square 1080 × 1080, cropped to fill' },
  { label: '1200×630', width: 1200, height: 630, fit: 'cover', hint: 'Link preview 1200 × 630, cropped to fill' }
]
export const SCALE_PRESETS = [75, 50, 25]
export const CROP_ASPECTS = ['free', 'original', '1:1', '4:3', '3:2', '16:9', '4:5', '9:16'] as const

export const DEFAULT_SETTINGS: OutputSettings = {
  format: 'webp',
  quality: 80,
  qualityMode: 'quality',
  targetKB: 250,
  background: '#ffffff',
  anchor: 'c',
  resizeMode: 'none',
  width: 1920,
  height: 1920,
  fit: 'inside',
  scale: 50
}

const ANCHORS = ['tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br']

/** A whole number from min to max, or the fallback when it isn't one. */
function whole(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : fallback
}

/**
 * Settings as saved, made safe to use: anything missing, unknown or out of range goes back to
 * its default. Settings saved by an older version, with a single "longest side", are moved over.
 */
export function normalizeSettings(saved: Record<string, unknown> | null): OutputSettings {
  const s = saved ?? {}
  const pick = <T extends string>(v: unknown, allowed: readonly string[], fallback: T): T =>
    (allowed.includes(v as string) ? v : fallback) as T
  const side = (v: unknown, fallback: number | null) => (v === null ? null : whole(v, 1, 20000, fallback ?? 1920))
  const next: OutputSettings = {
    format: pick(s.format, ALL_FORMATS.map(f => f.id), DEFAULT_SETTINGS.format),
    quality: whole(s.quality, 1, 100, DEFAULT_SETTINGS.quality),
    qualityMode: pick(s.qualityMode, ['quality', 'size', 'lossless'], DEFAULT_SETTINGS.qualityMode),
    targetKB: whole(s.targetKB, 1, 1_000_000, DEFAULT_SETTINGS.targetKB),
    background: typeof s.background === 'string' && /^#[0-9a-f]{6}$/i.test(s.background) ? s.background : DEFAULT_SETTINGS.background,
    anchor: pick(s.anchor, ANCHORS, DEFAULT_SETTINGS.anchor),
    resizeMode: pick(s.resizeMode, ['none', 'scale', 'size'], DEFAULT_SETTINGS.resizeMode),
    width: side(s.width, DEFAULT_SETTINGS.width),
    height: side(s.height, DEFAULT_SETTINGS.height),
    fit: pick(s.fit, ['inside', 'cover', 'stretch'], DEFAULT_SETTINGS.fit),
    scale: whole(s.scale, 1, 100, DEFAULT_SETTINGS.scale)
  }
  if (s.resizeMode === 'fit') {
    const long = whole(s.longEdge, 1, 20000, 1920)
    Object.assign(next, { resizeMode: 'size', width: long, height: long, fit: 'inside' })
  }
  return next
}

/** Both sides set: the fit mode matters. One side set: the other follows the picture. */
export function hasBox(settings: OutputSettings): boolean {
  return settings.resizeMode === 'size' && !!settings.width && !!settings.height
}

export function defaultEdits(): ImageEdits {
  return {
    rotation: 0,
    flipH: false,
    flipV: false,
    crop: null,
    cropAspect: 'free',
    brightness: 0,
    contrast: 0,
    saturation: 0,
    sharpness: 0,
    filter: 'none',
    effect: NO_EFFECT
  }
}

export function hasEffect(edits: ImageEdits): boolean {
  return !!edits.effect && edits.effect.kind !== 'none'
}

/** The format an item will be written in. HEIC and SVG cannot be written, so they fall back. */
export function targetFormat(item: Pick<WorkItem, 'sourceFormat'>, settings: OutputSettings): ImageFormat {
  if (settings.format !== 'original') return settings.format
  const source = item.sourceFormat
  if (source === 'heic') return 'jpeg'
  if (source === 'svg') return 'png'
  if (source && isImageFormat(source)) return source
  return 'webp'
}

/** The picture's size after rotation: a quarter turn swaps the sides. */
export function rotatedSize(item: Pick<WorkItem, 'width' | 'height' | 'edits'>): { width: number; height: number } {
  const quarter = item.edits.rotation === 90 || item.edits.rotation === 270
  return { width: quarter ? item.height! : item.width!, height: quarter ? item.width! : item.height! }
}

/** Size after rotation and the hand-drawn crop, before any resize. */
export function editedDimensions(item: Pick<WorkItem, 'width' | 'height' | 'edits'>): { width: number; height: number } | null {
  if (!item.width || !item.height) return null
  let { width, height } = rotatedSize(item)
  if (item.edits.crop) {
    width = Math.max(1, Math.round(width * item.edits.crop.width))
    height = Math.max(1, Math.round(height * item.edits.crop.height))
  }
  return { width, height }
}

/**
 * The part of the rotated picture that ends up in the file: the hand-drawn crop, then, when
 * filling a box, the centred piece with the box's shape.
 */
export function finalCrop(
  item: Pick<WorkItem, 'width' | 'height' | 'edits'>,
  settings: OutputSettings
): CropFraction | null {
  const base = item.edits.crop
  if (!item.width || !item.height || !hasBox(settings) || settings.fit !== 'cover') return base
  const full = rotatedSize(item)
  const c = base ?? { x: 0, y: 0, width: 1, height: 1 }
  const regionW = c.width * full.width
  const regionH = c.height * full.height
  const target = settings.width! / settings.height!
  if (Math.abs(regionW / regionH - target) < 0.001) return base
  const a = settings.anchor ?? 'c'
  const fx = a.includes('l') ? 0 : a.includes('r') ? 1 : 0.5
  const fy = a.startsWith('t') ? 0 : a.startsWith('b') ? 1 : 0.5
  if (regionW / regionH > target) {
    const w = (regionH * target) / full.width
    return { x: c.x + (c.width - w) * fx, y: c.y, width: w, height: c.height }
  }
  const h = regionW / target / full.height
  return { x: c.x, y: c.y + (c.height - h) * fy, width: c.width, height: h }
}

/** Size of the piece in finalCrop, in source pixels. */
export function shapedDimensions(
  item: Pick<WorkItem, 'width' | 'height' | 'edits'>,
  settings: OutputSettings
): { width: number; height: number } | null {
  if (!item.width || !item.height) return null
  const full = rotatedSize(item)
  const c = finalCrop(item, settings)
  if (!c) return full
  return { width: Math.max(1, Math.round(full.width * c.width)), height: Math.max(1, Math.round(full.height * c.height)) }
}

/** Final pixel size. Fitting inside a box never enlarges; filling or stretching hits the box exactly. */
export function outputDimensions(
  item: Pick<WorkItem, 'width' | 'height' | 'edits'>,
  settings: OutputSettings
): { width: number; height: number } | null {
  const shaped = shapedDimensions(item, settings)
  if (!shaped) return null
  if (settings.resizeMode === 'scale') {
    const f = Math.min(1, settings.scale / 100)
    return { width: Math.max(1, Math.round(shaped.width * f)), height: Math.max(1, Math.round(shaped.height * f)) }
  }
  if (settings.resizeMode !== 'size' || (!settings.width && !settings.height)) return shaped
  if (hasBox(settings) && settings.fit !== 'inside') {
    return { width: settings.width!, height: settings.height! }
  }
  const f = Math.min(
    1,
    settings.width ? settings.width / shaped.width : Infinity,
    settings.height ? settings.height / shaped.height : Infinity
  )
  return { width: Math.max(1, Math.round(shaped.width * f)), height: Math.max(1, Math.round(shaped.height * f)) }
}

export function buildConvertOpts(item: WorkItem, settings: OutputSettings): ImageConvertOpts {
  const to = targetFormat(item, settings)
  const edits = item.edits
  const opts: ImageConvertOpts = { to }

  if (!isLossless(to)) {
    if (settings.qualityMode === 'lossless' && LOSSLESS_CAPABLE.has(to)) opts.lossless = true
    // Aim under the target, and never above the original file's size.
    else if (settings.qualityMode === 'size' && settings.targetKB > 0) opts.targetBytes = Math.round(Math.min(settings.targetKB * 1000, item.size || Infinity))
    else opts.quality = settings.quality / 100
  }
  if (to === 'jpeg') opts.background = settings.background
  if (edits.rotation) opts.rotation = edits.rotation
  if (edits.flipH) opts.flipH = true
  if (edits.flipV) opts.flipV = true

  const crop = finalCrop(item, settings)
  if (crop && item.width && item.height) {
    const { width: w, height: h } = rotatedSize(item)
    opts.crop = {
      x: Math.round(crop.x * w),
      y: Math.round(crop.y * h),
      width: Math.max(1, Math.round(crop.width * w)),
      height: Math.max(1, Math.round(crop.height * h))
    }
  }

  const shaped = shapedDimensions(item, settings)
  const out = outputDimensions(item, settings)
  if (shaped && out && (out.width !== shaped.width || out.height !== shaped.height)) {
    opts.width = out.width
    opts.height = out.height
  }

  if (edits.brightness || edits.contrast || edits.saturation || edits.sharpness) {
    opts.adjustments = {
      brightness: edits.brightness,
      contrast: edits.contrast,
      saturation: edits.saturation,
      sharpness: edits.sharpness
    }
  }
  if (edits.filter !== 'none') opts.filter = edits.filter
  if (hasEffect(edits)) opts.effect = { ...edits.effect }

  return opts
}

export function optsKey(opts: ImageConvertOpts): string {
  return JSON.stringify(opts)
}

/** Everything that changes how the picture looks, but not the format or quality. */
export function lookKey(opts: ImageConvertOpts): string {
  const rest: Partial<ImageConvertOpts> = { ...opts }
  delete rest.to
  delete rest.quality
  delete rest.targetBytes
  delete rest.lossless
  return JSON.stringify(rest)
}

export function outputFilename(name: string, format: ImageFormat): string {
  const base = name.replace(/\.[^/.]+$/, '') || 'image'
  return `${base}.${FILE_EXTENSION[format]}`
}

export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`
  if (bytes < 1000 * 1000) return `${(bytes / 1000).toFixed(bytes < 10_000 ? 1 : 0)} KB`
  return `${(bytes / 1000 / 1000).toFixed(bytes < 10_000_000 ? 2 : 1)} MB`
}

/** Change from before to after as a signed whole percentage, e.g. "−83%" or "+12%". */
export function formatChange(before: number, after: number): string {
  if (before <= 0) return '—'
  const pct = Math.round(((after - before) / before) * 100)
  if (pct === 0) return '0%'
  return pct < 0 ? `−${Math.abs(pct)}%` : `+${pct}%`
}

/** What a quality setting means, in words. */
export function describeQuality(q: number): string {
  if (q >= 92) return 'Nearly lossless. Files stay large.'
  if (q >= 75) return 'Looks the same as the original to most people.'
  if (q >= 55) return 'Smaller. Fine detail starts to soften.'
  if (q >= 30) return 'Much smaller. You’ll notice it up close.'
  return 'Tiny files that look visibly rough.'
}

/** A size split into number and unit, for setting the unit smaller. */
export function bytesParts(bytes: number): { value: string; unit: string } {
  const [value = '0', unit = 'B'] = formatBytes(Math.max(0, Math.round(bytes))).split(' ')
  return { value, unit }
}
