import type { Effect } from './effects'
import type { FilterPreset, ImageFormat, OriginalImageFormat } from '@/constants/image'
import type { RotationAngle } from '@/workers/types'

export type OutputChoice = 'original' | ImageFormat
export type ResizeMode = 'none' | 'scale' | 'size'

/** How an image meets a width and height: inside the box, filling it (cropped), or stretched to it. */
export type FitMode = 'inside' | 'cover' | 'stretch'

/** How a lossy format is tuned: by a quality number, by a file size to stay under, or not at all. */
export type QualityMode = 'quality' | 'size' | 'lossless'

/** Which part of the picture Fill keeps: a 3×3 grid, columns then rows. */
export type Anchor = 'tl' | 't' | 'tr' | 'l' | 'c' | 'r' | 'bl' | 'b' | 'br'

export interface OutputSettings {
  format: OutputChoice
  /** 1–100 */
  quality: number
  qualityMode: QualityMode
  /** Kilobytes to stay under when qualityMode is 'size' */
  targetKB: number
  /** What transparent areas become in formats without transparency (JPEG) */
  background: string
  anchor: Anchor
  resizeMode: ResizeMode
  /** Pixels when resizeMode is 'size'; null means "follow the other side". */
  width: number | null
  height: number | null
  fit: FitMode
  /** Percentage when resizeMode is 'scale' */
  scale: number
}

/** Crop rectangle as fractions (0–1) of the rotated and flipped image. */
export interface CropFraction {
  x: number
  y: number
  width: number
  height: number
}

export interface ImageEdits {
  rotation: RotationAngle
  flipH: boolean
  flipV: boolean
  crop: CropFraction | null
  cropAspect: string
  brightness: number
  contrast: number
  saturation: number
  sharpness: number
  filter: FilterPreset
  /** Pixelate, dither, ASCII and the rest: drawn after the light and colour edits */
  effect: Effect
}

export type ItemStatus = 'waiting' | 'working' | 'done' | 'error'

export interface ItemResult {
  blob: Blob
  url: string
  /** URL the browser can display; differs from url when the format is not displayable */
  displayUrl: string
  size: number
  width: number
  height: number
  format: ImageFormat
  key: string
  /** lookKey of the settings it was made with */
  look: string
  /** A quick first encode; the real one replaces it */
  draft: boolean
  /** The quality that was used (found by the size search when aiming for a file size) */
  quality: number | null
  /** The picture had transparent pixels */
  hasAlpha: boolean
  /** A strip preview: the decoded bands put together, with no file behind it yet */
  frame?: ImageBitmap
}

export interface WorkItem {
  id: string
  file: File
  name: string
  size: number
  sourceFormat: OriginalImageFormat | null
  width: number | null
  height: number | null
  thumbUrl: string | null
  previewUrl: string | null
  edits: ImageEdits
  status: ItemStatus
  progress: number
  error: string | null
  errorKey: string | null
  result: ItemResult | null
  /** The file sent to the encoder: the original, or a PNG raster of an SVG */
  sourceFile: File | null
}
