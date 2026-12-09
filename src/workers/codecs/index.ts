import type { ImageFormat } from '@/constants/image'
import type { ImageConvertOpts } from '@/workers/types'
import { IMAGE_MIME_TYPES } from '@/constants/image'
import type { WorkerResizeOptions } from '@jsquash/resize/meta'
import type { OptimiseOptions } from '@jsquash/oxipng/meta'
import type { EncodeOptions as JpegEncodeOptions } from '@jsquash/jpeg/meta'
import type { EncodeOptions as WebpEncodeOptions } from '@jsquash/webp/meta'
import type { EncodeOptions as AvifEncodeOptions } from '@jsquash/avif/meta'

// HEIC is detected and decoded, but cannot be encoded.
export type AvailableCodec = ImageFormat | 'heic'

interface CodecModule {
  decode: (buffer: ArrayBuffer, pageIndex?: number) => Promise<JSquashImageData>
  encode: (imageData: JSquashImageData, options?: unknown) => Promise<ArrayBuffer>
}

interface JSquashImageData {
  data: Uint8ClampedArray<ArrayBufferLike>
  width: number
  height: number
}

function toClampedArray(data: Uint8Array | Uint8ClampedArray<ArrayBufferLike>): Uint8ClampedArray<ArrayBuffer> {
  if (data instanceof Uint8ClampedArray && data.buffer instanceof ArrayBuffer) {
    return data as Uint8ClampedArray<ArrayBuffer>
  }
  return Uint8ClampedArray.from(data) as Uint8ClampedArray<ArrayBuffer>
}

function normalizeImageData(result: { data: Uint8Array | Uint8ClampedArray<ArrayBufferLike>; width: number; height: number }): JSquashImageData {
  return {
    data: toClampedArray(result.data),
    width: result.width,
    height: result.height
  }
}

function toImageData(image: JSquashImageData): ImageData {
  return new ImageData(toClampedArray(image.data), image.width, image.height)
}

/*
 * Each codec is loaded the first time it is needed, so a worker that only ever writes WebP
 * never downloads or compiles the AVIF and JPEG XL encoders.
 */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null
  return () => {
    pending ??= load().catch((error) => {
      pending = null
      throw error
    })
    return pending
  }
}

const loadPng = once(async (): Promise<CodecModule> => {
  const png = await import('@jsquash/png')
  return {
    decode: async (buffer: ArrayBuffer) => normalizeImageData(await png.decode(buffer)),
    encode: async (imageData, options) => png.encode(toImageData(imageData), options as Parameters<typeof png.encode>[1])
  }
})

const loadJpeg = once(async (): Promise<CodecModule> => {
  const jpeg = await import('@jsquash/jpeg')
  return {
    decode: async (buffer: ArrayBuffer) => normalizeImageData(await jpeg.decode(buffer)),
    encode: async (imageData, options) => jpeg.encode(toImageData(imageData), options as Partial<JpegEncodeOptions>)
  }
})

const loadWebp = once(async (): Promise<CodecModule> => {
  const webp = await import('@jsquash/webp')
  return {
    decode: async (buffer: ArrayBuffer) => normalizeImageData(await webp.decode(buffer)),
    encode: async (imageData, options) => webp.encode(toImageData(imageData), options as Partial<WebpEncodeOptions>)
  }
})

const loadAvif = once(async (): Promise<CodecModule> => {
  const avif = await import('@jsquash/avif')
  return {
    decode: async (buffer: ArrayBuffer) => {
      const result = await avif.decode(buffer)
      if (!result) throw new Error('AVIF decode failed')
      return normalizeImageData(result)
    },
    encode: async (imageData, options) =>
      avif.encode(toImageData(imageData), options as (Partial<AvifEncodeOptions> & { bitDepth?: 8 }))
  }
})

const loadJxl = once(async (): Promise<CodecModule> => {
  const jxl = await import('@jsquash/jxl')
  return {
    decode: async (buffer: ArrayBuffer) => {
      const result = await jxl.decode(buffer)
      if (!result) throw new Error('JXL decode failed')
      return normalizeImageData(result)
    },
    encode: async (imageData, options) => jxl.encode(toImageData(imageData), options as Parameters<typeof jxl.encode>[1])
  }
})

const loadOxipng = once(async () => {
  const oxipng = await import('@jsquash/oxipng')
  return (buffer: ArrayBuffer, options?: Partial<OptimiseOptions>): Promise<ArrayBuffer> =>
    oxipng.optimise(buffer, options as Parameters<typeof oxipng.optimise>[1])
})

const loadResize = once(async () => {
  const resize = await import('@jsquash/resize')
  return async (
    imageData: JSquashImageData,
    options: Partial<WorkerResizeOptions> & { width: number; height: number }
  ): Promise<JSquashImageData> => {
    const result = await resize.default(toImageData(imageData), options)
    if (!result) throw new Error('Resize failed')
    return normalizeImageData(result as ImageData)
  }
})

const loadBmp = once(() => import('./local-bmp'))
const loadTiff = once(() => import('./local-tiff'))
const loadIco = once(() => import('./local-ico'))
const loadHeic = once(() => import('./local-heic'))

export function getMimeType(format: AvailableCodec): string {
  return IMAGE_MIME_TYPES[format]
}

export function detectFormat(bytes: Uint8Array): AvailableCodec | null {
  if (bytes.length >= 12) {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) {
      return 'png'
    }
    if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) {
      return 'jpeg'
    }
    if (bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
      return 'webp'
    }
    if (bytes[0] === 0x42 && bytes[1] === 0x4D) {
      return 'bmp'
    }
    if (
      (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2A && bytes[3] === 0x00) ||
      (bytes[0] === 0x4D && bytes[1] === 0x4D && bytes[2] === 0x00 && bytes[3] === 0x2A)
    ) {
      return 'tiff'
    }
    if (bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x01 && bytes[3] === 0x00) {
      return 'ico'
    }
    if (
      bytes[4] === 0x66 &&
      bytes[5] === 0x74 &&
      bytes[6] === 0x79 &&
      bytes[7] === 0x70
    ) {
      const brand = String.fromCharCode(
        bytes[8]!,
        bytes[9]!,
        bytes[10]!,
        bytes[11]!
      )
      if (brand === 'avif' || brand === 'avis' || brand === 'av01') {
        return 'avif'
      }
      const heicBrands = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1']
      if (heicBrands.includes(brand)) {
        return 'heic'
      }
    }
    if (bytes[0] === 0xFF && bytes[1] === 0x0A) {
      return 'jxl'
    }
    if (
      bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x00 && bytes[3] === 0x0C &&
      bytes[4] === 0x4A && bytes[5] === 0x58 && bytes[6] === 0x4C && bytes[7] === 0x20 &&
      bytes[8] === 0x0D && bytes[9] === 0x0A && bytes[10] === 0x87 && bytes[11] === 0x0A
    ) {
      return 'jxl'
    }
  }

  return null
}

/** A still GIF's picture, its see-through parts kept. */
async function decodeGif(buffer: ArrayBuffer): Promise<JSquashImageData> {
  const { GifReader } = await import('omggif')
  const reader = new GifReader(new Uint8Array(buffer))
  const data = new Uint8ClampedArray(reader.width * reader.height * 4)
  reader.decodeAndBlitFrameRGBA(0, data)
  return { width: reader.width, height: reader.height, data }
}

export async function decodeImage(buffer: ArrayBuffer): Promise<JSquashImageData> {
  const head = new Uint8Array(buffer, 0, Math.min(6, buffer.byteLength))
  if (head.length === 6 && String.fromCharCode(...head).startsWith('GIF8')) return decodeGif(buffer)
  const format = detectFormat(new Uint8Array(buffer))
  switch (format) {
    case 'png': return (await loadPng()).decode(buffer)
    case 'jpeg': return (await loadJpeg()).decode(buffer)
    case 'webp': return (await loadWebp()).decode(buffer)
    case 'avif': return (await loadAvif()).decode(buffer)
    case 'jxl': return (await loadJxl()).decode(buffer)
    case 'heic': return normalizeImageData(await (await loadHeic()).decode(buffer))
    case 'bmp': return (await loadBmp()).decode(buffer)
    case 'tiff': return (await loadTiff()).decode(buffer)
    case 'ico': return (await loadIco()).decode(buffer)
    default: return fallbackDecode(buffer)
  }
}

async function fallbackDecode(buffer: ArrayBuffer): Promise<JSquashImageData> {
  const attempts: Array<() => Promise<JSquashImageData>> = [
    async () => (await loadPng()).decode(buffer),
    async () => (await loadJpeg()).decode(buffer),
    async () => (await loadWebp()).decode(buffer),
    async () => (await loadAvif()).decode(buffer),
    async () => (await loadJxl()).decode(buffer),
    async () => normalizeImageData(await (await loadHeic()).decode(buffer)),
    async () => (await loadBmp()).decode(buffer),
    async () => (await loadTiff()).decode(buffer),
    async () => (await loadIco()).decode(buffer)
  ]
  for (const attempt of attempts) {
    try {
      return await attempt()
    } catch {
      continue
    }
  }
  throw new Error('Unsupported image format')
}

export async function resizeImageData(
  imageData: JSquashImageData,
  targetWidth: number,
  targetHeight: number
): Promise<JSquashImageData> {
  const resize = await loadResize()
  return resize(imageData, { width: targetWidth, height: targetHeight, method: 'lanczos3' })
}

/** Tiles let the threaded AVIF encoder work on parts of a large picture at once. */
function avifTiles(image: JSquashImageData) {
  const big = image.width * image.height
  if (big < 1_000_000) return {}
  return { tileColsLog2: 1, tileRowsLog2: big > 4_000_000 ? 1 : 0 }
}

/** Load (and compile) the encoder for a format ahead of time. */
export async function warmEncoder(format: ImageFormat): Promise<void> {
  const tiny: JSquashImageData = { width: 8, height: 8, data: new Uint8ClampedArray(8 * 8 * 4).fill(128) }
  await encodeImage(tiny, format, { quality: 0.5, draft: true })
  if (format === 'png') await loadOxipng()
}

/**
 * A draft is a quick encode shown while the real one is made: the same pixels with faster
 * settings, so the picture and its size appear at once and are refined a moment later.
 */
export async function encodeImage(
  imageData: JSquashImageData,
  format: ImageFormat,
  opts: Pick<ImageConvertOpts, 'quality'> & { draft?: boolean; lossless?: boolean }
): Promise<ArrayBuffer> {
  const quality = Math.max(1, Math.min(100, Math.round((opts.quality ?? 0.85) * 100)))
  const draft = !!opts.draft
  const lossless = !!opts.lossless

  switch (format) {
    case 'png': {
      const encoded = await (await loadPng()).encode(imageData)
      if (draft) return encoded
      // Level 2 on big pictures takes seconds for a percent or two; level 1 is enough there.
      const level = imageData.width * imageData.height > 4_000_000 ? 1 : 2
      return (await loadOxipng())(encoded, { level })
    }
    case 'jpeg': {
      if (draft && typeof OffscreenCanvas !== 'undefined') {
        // The browser's own JPEG encoder is many times faster than MozJPEG, which is all a draft needs.
        const canvas = new OffscreenCanvas(imageData.width, imageData.height)
        canvas.getContext('2d')!.putImageData(toImageData(imageData), 0, 0)
        const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: quality / 100 })
        return blob.arrayBuffer()
      }
      return (await loadJpeg()).encode(imageData, { quality })
    }
    case 'webp':
      if (lossless) return (await loadWebp()).encode(imageData, { lossless: 1, quality: draft ? 0 : 75, method: draft ? 0 : 4, exact: 1 })
      return (await loadWebp()).encode(imageData, { quality, method: draft ? 0 : 4 })
    case 'avif':
      // Speed 8 is about twice as fast as the default 6 for files about 2% larger.
      return (await loadAvif()).encode(imageData, { quality, speed: draft ? 10 : 8, lossless, ...avifTiles(imageData) })
    case 'jxl':
      return (await loadJxl()).encode(imageData, { quality: lossless ? 100 : quality, lossless, effort: draft ? 1 : 5 })
    case 'bmp':
      return (await loadBmp()).encode(imageData)
    case 'tiff':
      return (await loadTiff()).encode(imageData)
    case 'ico':
      return (await loadIco()).encode(imageData)
    default:
      throw new Error(`Unsupported encode format: ${format}`)
  }
}

export type { JSquashImageData }
