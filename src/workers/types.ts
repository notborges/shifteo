import type { Effect } from '@/app/effects'
import type { FilterPreset, ImageFormat } from '@/constants/image'

export type RotationAngle = 0 | 90 | 180 | 270

export interface CropRegion {
  x: number
  y: number
  width: number
  height: number
}

export interface ImageAdjustments {
  brightness?: number
  contrast?: number
  saturation?: number
  sharpness?: number
}

export interface ImageConvertOpts {
  to: ImageFormat
  quality?: number
  width?: number
  height?: number
  rotation?: RotationAngle
  flipH?: boolean
  flipV?: boolean
  crop?: CropRegion
  adjustments?: ImageAdjustments
  filter?: FilterPreset
  /** Drawn after the light and colour edits, at the finished size */
  effect?: Effect
  /** Search the quality so the file stays under this many bytes */
  targetBytes?: number
  /** Lossless mode for WebP, AVIF and JPEG XL */
  lossless?: boolean
  /** Flatten transparency onto this colour (for JPEG) */
  background?: string
  /** Quick encode settings for a first look; not part of the result's identity. */
  draft?: boolean
  /** The browser can't show the output format: also return a PNG of the result for the screen. */
  display?: boolean
  /** Stop before encoding and return the finished pixels, shared, for the strip previews. */
  pixels?: boolean
  /** A quality the size search should try first (from the preview); not part of the identity. */
  qualityHint?: number
}

/** One horizontal band of a shared picture, encoded on its own for a fast parallel preview. */
export interface StripJob {
  pixels: SharedArrayBuffer
  width: number
  /** First row of the band */
  y: number
  rows: number
  to: ImageFormat
  quality?: number
  lossless?: boolean
}

/** Decode encoded bytes the browser can't show itself (JPEG XL) to a bitmap. */
export interface ShowJob {
  buffer: ArrayBuffer
}

export interface ImageConvertResult {
  blob: Blob
  size: number
  width: number
  height: number
  format: ImageFormat
  /** A screen-only PNG of the encoded result, when asked for with `display` */
  displayBlob?: Blob
  /** Quality used, 0–1 (the found one when searching for a size) */
  quality?: number
  hasAlpha: boolean
  /** The finished pixels, when asked for with `pixels` */
  pixels?: SharedArrayBuffer
}
