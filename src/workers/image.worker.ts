import type { ImageConvertOpts, ImageConvertResult, ShowJob, StripJob } from './types'
import {
  decodeImage,
  detectFormat,
  encodeImage,
  getMimeType,
  resizeImageData,
  warmEncoder,
  type JSquashImageData
} from './codecs'
import { stripMetadata } from './metadata'
import { applyTone, type Tone } from '@/app/pixels'
import { applyEffect } from '@/app/effects'
import { hex as parseHex } from '@/app/colour'
import { MAX_SIZE_Q, findQuality, predictQuality } from './sizeSearch'

/*
 * One conversion runs in four steps: decode, shape (rotate, flip, crop, resize), tone, encode.
 * Each worker keeps the steps for the image it last worked on, so changing the quality only
 * encodes again, and changing a colour slider skips decoding and resizing.
 */

class Cancelled extends Error {
  constructor() {
    super('cancelled')
  }
}

interface Step<T> {
  key: string
  value: T
}

interface Cache {
  itemId: string
  decoded: Step<Source> | null
  shaped: Step<JSquashImageData & { hasAlpha: boolean }> | null
  toned: Step<JSquashImageData> | null
  /** What the last file size search learned */
  search: Step<SizeSearch> | null
}

/** A decoded picture: a bitmap when the browser decoded it, raw pixels when a codec did. */
type Source = { kind: 'bitmap'; bitmap: ImageBitmap } | { kind: 'pixels'; image: JSquashImageData }

let cache: Cache | null = null
const cancelled = new Set<number>()
const canvasOk = typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap !== 'undefined'
/** Formats the browser decodes faster than the codecs, and with EXIF orientation applied. */
const NATIVE = new Set(['jpeg', 'png', 'webp', 'avif'])

function dropCache() {
  if (cache?.decoded?.value.kind === 'bitmap') cache.decoded.value.bitmap.close()
  cache = null
}

/** Let queued messages (a cancel) arrive between steps. */
async function checkpoint(id: number) {
  await new Promise(resolve => setTimeout(resolve, 0))
  if (cancelled.has(id)) throw new Cancelled()
}

/* Decode */

async function decode(buffer: ArrayBuffer): Promise<Source> {
  const format = detectFormat(new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 16)))
  if (canvasOk && format && NATIVE.has(format)) {
    try {
      const bitmap = await createImageBitmap(new Blob([buffer]), { premultiplyAlpha: 'none', colorSpaceConversion: 'default' })
      return { kind: 'bitmap', bitmap }
    } catch {
      // Fall through to the codec.
    }
  }
  return { kind: 'pixels', image: await decodeImage(buffer) }
}

/* Shape */

function shapeKey(opts: ImageConvertOpts) {
  return JSON.stringify([opts.rotation ?? 0, !!opts.flipH, !!opts.flipV, opts.crop ?? null, opts.width ?? null, opts.height ?? null])
}

async function toBitmap(source: Source): Promise<ImageBitmap> {
  if (source.kind === 'bitmap') return source.bitmap
  const { data, width, height } = source.image
  return createImageBitmap(new ImageData(new Uint8ClampedArray(data), width, height), { premultiplyAlpha: 'none' })
}

/** Rotate, flip and crop in one draw, then resize with the browser's high-quality scaler. */
async function shapeOnCanvas(source: Source, opts: ImageConvertOpts): Promise<JSquashImageData> {
  const bitmap = await toBitmap(source)
  try {
    const quarter = opts.rotation === 90 || opts.rotation === 270
    const fullW = quarter ? bitmap.height : bitmap.width
    const fullH = quarter ? bitmap.width : bitmap.height
    const crop = opts.crop ?? { x: 0, y: 0, width: fullW, height: fullH }
    const plain = !opts.rotation && !opts.flipH && !opts.flipV && !opts.crop

    let shaped: ImageBitmap | OffscreenCanvas = bitmap
    if (!plain) {
      const canvas = new OffscreenCanvas(crop.width, crop.height)
      const ctx = canvas.getContext('2d')!
      ctx.translate(-crop.x, -crop.y)
      ctx.translate(fullW / 2, fullH / 2)
      ctx.scale(opts.flipH ? -1 : 1, opts.flipV ? -1 : 1)
      ctx.rotate(((opts.rotation ?? 0) * Math.PI) / 180)
      ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2)
      shaped = canvas
    }

    const outW = opts.width ?? crop.width
    const outH = opts.height ?? crop.height
    let final: ImageBitmap | OffscreenCanvas = shaped
    if (outW !== crop.width || outH !== crop.height) {
      final = await createImageBitmap(shaped, { resizeWidth: outW, resizeHeight: outH, resizeQuality: 'high' })
    }

    const out = new OffscreenCanvas(outW, outH)
    const octx = out.getContext('2d', { willReadFrequently: true })!
    octx.drawImage(final, 0, 0)
    const data = octx.getImageData(0, 0, outW, outH)
    if (final !== shaped) (final as ImageBitmap).close()
    return { width: outW, height: outH, data: data.data }
  } finally {
    if (source.kind === 'pixels') bitmap.close()
  }
}

/* Fallback for browsers without OffscreenCanvas: plain loops and the Lanczos codec. */

function rotatePixels(image: JSquashImageData, angle: 0 | 90 | 180 | 270): JSquashImageData {
  if (!angle) return image
  const { width, height } = image
  const src = new Uint32Array(image.data.buffer, image.data.byteOffset, width * height)
  const w = angle === 180 ? width : height
  const h = angle === 180 ? height : width
  const dst = new Uint32Array(w * h)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = src[y * width + x]!
      if (angle === 90) dst[x * w + (height - 1 - y)] = v
      else if (angle === 180) dst[(height - 1 - y) * w + (width - 1 - x)] = v
      else dst[(width - 1 - x) * w + y] = v
    }
  }
  return { width: w, height: h, data: new Uint8ClampedArray(dst.buffer) }
}

function flipPixels(image: JSquashImageData, h: boolean, v: boolean): JSquashImageData {
  if (!h && !v) return image
  const { width, height } = image
  const src = new Uint32Array(image.data.buffer, image.data.byteOffset, width * height)
  const dst = new Uint32Array(width * height)
  for (let y = 0; y < height; y++) {
    const sy = v ? height - 1 - y : y
    for (let x = 0; x < width; x++) {
      dst[y * width + x] = src[sy * width + (h ? width - 1 - x : x)]!
    }
  }
  return { width, height, data: new Uint8ClampedArray(dst.buffer) }
}

function cropPixels(image: JSquashImageData, c: NonNullable<ImageConvertOpts['crop']>): JSquashImageData {
  const x = Math.max(0, Math.min(c.x, image.width))
  const y = Math.max(0, Math.min(c.y, image.height))
  const w = Math.min(c.width, image.width - x)
  const h = Math.min(c.height, image.height - y)
  if (w <= 0 || h <= 0) throw new Error('Invalid crop region')
  const out = new Uint8ClampedArray(w * h * 4)
  for (let row = 0; row < h; row++) {
    const start = ((y + row) * image.width + x) * 4
    out.set(image.data.subarray(start, start + w * 4), row * w * 4)
  }
  return { width: w, height: h, data: out }
}

async function shapeWithLoops(image: JSquashImageData, opts: ImageConvertOpts): Promise<JSquashImageData> {
  image = rotatePixels(image, opts.rotation ?? 0)
  image = flipPixels(image, !!opts.flipH, !!opts.flipV)
  if (opts.crop) image = cropPixels(image, opts.crop)
  if (opts.width && opts.height && (opts.width !== image.width || opts.height !== image.height)) {
    image = await resizeImageData(image, opts.width, opts.height)
  }
  return image
}

async function shape(source: Source, buffer: ArrayBuffer, opts: ImageConvertOpts): Promise<JSquashImageData> {
  if (canvasOk) {
    try {
      return await shapeOnCanvas(source, opts)
    } catch (error) {
      // Very large pictures can exceed what a canvas holds; the loops have no such limit.
      console.warn('[Worker] Canvas shaping failed, using the fallback', error)
    }
  }
  const pixels = source.kind === 'pixels' ? source.image : await decodeImage(buffer)
  return shapeWithLoops(pixels, opts)
}

/* Tone */

function toneOf(opts: ImageConvertOpts): Tone {
  return {
    brightness: opts.adjustments?.brightness ?? 0,
    contrast: opts.adjustments?.contrast ?? 0,
    saturation: opts.adjustments?.saturation ?? 0,
    sharpness: opts.adjustments?.sharpness ?? 0,
    filter: opts.filter ?? 'none'
  }
}

/* Transparency */

function hasTransparency(image: JSquashImageData): boolean {
  const d = image.data
  for (let i = 3; i < d.length; i += 4) if (d[i]! < 255) return true
  return false
}

/** Composite onto a solid colour, for formats that can't hold transparency. */
function flatten(image: JSquashImageData, hex: string): JSquashImageData {
  const [r, g, b] = parseHex(hex)
  const src = image.data
  const out = new Uint8ClampedArray(src.length)
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3]! / 255
    out[i] = src[i]! * a + r * (1 - a)
    out[i + 1] = src[i + 1]! * a + g * (1 - a)
    out[i + 2] = src[i + 2]! * a + b * (1 - a)
    out[i + 3] = 255
  }
  return { width: image.width, height: image.height, data: out }
}

/* File size target */

interface SizeSearch {
  /** Best quality by the draft encoder */
  draftQ: number
  /** Best quality by the real encoder, once known */
  finalQ: number | null
  /** Draft sizes tried, by quality */
  draftSizes: Map<number, number>
}

/**
 * The draft encoder finds a first answer fast, for the first look. The real encoder then
 * starts from that answer and refines it with two or three more encodes.
 */
async function encodeToSize(c: Cache, image: JSquashImageData, opts: ImageConvertOpts, id: number) {
  const target = opts.targetBytes!
  const key = JSON.stringify([opts.to, target])
  let search = c.search?.key === key ? c.search.value : null
  const kept = new Map<number, ArrayBuffer>()
  const sizeOf = async (q: number, draft: boolean) => {
    await checkpoint(id)
    const buffer = await encodeImage(image, opts.to, { quality: q / 100, draft })
    if (!draft) kept.set(q, buffer)
    return buffer.byteLength
  }

  // The preview already found the answer from the real encoder; check it and nudge if needed.
  if (!search && opts.qualityHint && !opts.draft) {
    const real = new Map<number, number>()
    const h = Math.min(MAX_SIZE_Q, Math.max(1, Math.round(opts.qualityHint)))
    const finalQ = await findQuality(q => sizeOf(q, false), target, 4, real, [h, h + 1], MAX_SIZE_Q)
    search = { draftQ: finalQ, finalQ, draftSizes: new Map() }
    c.search = { key, value: search }
  }

  if (!search) {
    const draftSizes = new Map<number, number>()
    const draftQ = await findQuality(q => sizeOf(q, true), target, 6, draftSizes, [60], MAX_SIZE_Q)
    search = { draftQ, finalQ: null, draftSizes }
    c.search = { key, value: search }
  }

  if (opts.draft) {
    return { buffer: await encodeImage(image, opts.to, { quality: search.draftQ / 100, draft: true }), quality: search.draftQ / 100 }
  }

  if (search.finalQ === null) {
    // One real encode at the draft's answer says how much smaller the real encoder writes;
    // the draft's curve, scaled by that, predicts the real answer, which is then refined.
    const real = new Map<number, number>()
    real.set(search.draftQ, await sizeOf(search.draftQ, false))
    const k = real.get(search.draftQ)! / (search.draftSizes.get(search.draftQ) ?? real.get(search.draftQ)!)
    const predicted = Math.min(MAX_SIZE_Q, predictQuality(search.draftSizes, target * 0.99, k))
    search.finalQ = await findQuality(q => sizeOf(q, false), target, 4, real, [predicted, predicted + 2], MAX_SIZE_Q)
  }
  const q = search.finalQ
  // The winning probe is already encoded; reuse it.
  return { buffer: kept.get(q) ?? await encodeImage(image, opts.to, { quality: q / 100 }), quality: q / 100 }
}

/* Run */

/**
 * `itemId` is the image whose steps this worker keeps. Without one, the job is a one-off
 * (decoding a result for the screen): it gets its own scratch space and leaves the held image alone.
 */
async function convertImage(
  id: number,
  itemId: string | null,
  buffer: ArrayBuffer,
  opts: ImageConvertOpts,
  progress: (p: number) => void
): Promise<ImageConvertResult> {
  if (itemId === null) {
    const scratch: Cache = { itemId: '', decoded: null, shaped: null, toned: null, search: null }
    try {
      return await runSteps(scratch, id, buffer, opts, progress)
    } finally {
      if (scratch.decoded?.value.kind === 'bitmap') scratch.decoded.value.bitmap.close()
    }
  }
  if (cache?.itemId !== itemId) {
    dropCache()
    cache = { itemId, decoded: null, shaped: null, toned: null, search: null }
  }
  return runSteps(cache, id, buffer, opts, progress)
}

async function runSteps(
  c: Cache,
  id: number,
  buffer: ArrayBuffer,
  opts: ImageConvertOpts,
  progress: (p: number) => void
): Promise<ImageConvertResult> {
  const decodeKey = String(buffer.byteLength)
  const sKey = shapeKey(opts)
  const tKey = JSON.stringify([toneOf(opts), opts.background ?? null, opts.effect ?? null])

  progress(0.05)

  if (c.decoded?.key !== decodeKey) {
    if (c.decoded?.value.kind === 'bitmap') c.decoded.value.bitmap.close()
    c.decoded = { key: decodeKey, value: await decode(buffer) }
    c.shaped = null
    c.toned = null
  }
  progress(0.25)
  await checkpoint(id)

  if (c.shaped?.key !== sKey) {
    const shaped = await shape(c.decoded.value, buffer, opts)
    c.shaped = { key: sKey, value: { ...shaped, hasAlpha: hasTransparency(shaped) } }
    c.toned = null
  }
  progress(0.45)
  await checkpoint(id)

  if (c.toned?.key !== tKey) {
    let toned: JSquashImageData = applyTone(c.shaped.value, toneOf(opts))
    if (opts.background && c.shaped.value.hasAlpha) toned = flatten(toned, opts.background)
    if (opts.effect) toned = applyEffect(toned, opts.effect)
    c.toned = { key: tKey, value: toned }
    c.search = null
  }
  progress(0.55)
  await checkpoint(id)

  const image = c.toned.value
  if (opts.pixels) {
    // Shared, so every worker can read its own band without a copy passing through.
    const pixels = new SharedArrayBuffer(image.data.byteLength)
    new Uint8ClampedArray(pixels).set(image.data)
    return { blob: new Blob(), size: 0, width: image.width, height: image.height, format: opts.to, hasAlpha: c.shaped.value.hasAlpha, pixels }
  }
  let quality = opts.quality
  let encoded: ArrayBuffer
  if (opts.targetBytes && !opts.lossless) {
    const found = await encodeToSize(c, image, opts, id)
    encoded = found.buffer
    quality = found.quality
  } else {
    encoded = await encodeImage(image, opts.to, { quality, draft: opts.draft, lossless: opts.lossless })
  }
  if (!opts.draft && (opts.to === 'png' || opts.to === 'jpeg' || opts.to === 'webp')) {
    encoded = stripMetadata(encoded, opts.to)
  }
  progress(1)

  const blob = new Blob([encoded], { type: getMimeType(opts.to) })

  // Decode what was just written, here, rather than sending it back to be decoded elsewhere.
  let displayBlob: Blob | undefined
  if (opts.display) {
    // A draft shows the pixels that went in (decoding JPEG XL takes longer than the draft);
    // the final shows the real decoded file.
    const shown = opts.draft ? image : await decodeImage(encoded)
    displayBlob = new Blob([await encodeImage(shown, 'png', { draft: true })], { type: 'image/png' })
  }
  return { blob, size: blob.size, width: image.width, height: image.height, format: opts.to, displayBlob, quality, hasAlpha: c.shaped.value.hasAlpha }
}

/* Strips: one band of a shared picture, encoded on its own. */

async function encodeStrip(job: StripJob): Promise<ArrayBuffer> {
  const length = job.width * job.rows * 4
  const data = new Uint8ClampedArray(length)
  data.set(new Uint8ClampedArray(job.pixels, job.y * job.width * 4, length))
  return encodeImage({ data, width: job.width, height: job.rows }, job.to, { quality: job.quality, lossless: job.lossless })
}

async function showStrip(job: ShowJob): Promise<ImageBitmap> {
  const image = await decodeImage(job.buffer)
  return createImageBitmap(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height))
}

self.addEventListener('message', async (event: MessageEvent) => {
  const { id, type, data } = event.data

  if (type === 'cancel') {
    cancelled.add(id)
    return
  }
  if (type === 'warm') {
    warmEncoder(data.format).catch(() => undefined)
    return
  }

  try {
    if (type === 'strip') {
      const buffer = await encodeStrip(data)
      self.postMessage({ id, result: buffer }, [buffer])
      return
    }
    if (type === 'show') {
      const bitmap = await showStrip(data)
      self.postMessage({ id, result: bitmap }, [bitmap])
      return
    }
    if (type === 'convert') {
      const result = await convertImage(id, data.itemId, data.buffer, data.opts, (progress) => {
        self.postMessage({ id, type: 'progress', progress })
      })
      self.postMessage({ id, result })
      return
    }
    throw new Error(`Unknown message type: ${type}`)
  } catch (error) {
    if (error instanceof Cancelled) {
      self.postMessage({ id, cancelled: true })
      return
    }
    console.error('[Worker] Error:', error)
    // A failure can leave a half-made step behind; start clean next time.
    if (type === 'convert') dropCache()
    self.postMessage({
      id,
      error: `Image conversion failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    })
  } finally {
    cancelled.delete(id)
  }
})
