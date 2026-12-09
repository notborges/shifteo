import { GifReader } from 'omggif'
import { GIFEncoder, applyPalette, quantize } from 'gifenc'
import { gifColors } from '@/app/video/plan'

/*
 * Moving images, frame by frame: reading a GIF's frames as the browser would show them, and making
 * GIFs and animated WebPs from a video's frames. Runs in the video worker.
 */

/** GIF87a or GIF89a */
export function isGifBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38
}

/** Players show a GIF frame of 0 or 10 ms for 100 ms; so does this. */
export function gifDelayMs(hundredths: number): number {
  return hundredths <= 1 ? 100 : hundredths * 10
}

export interface GifAnimation {
  width: number
  height: number
  count: number
  /** Milliseconds each frame is shown */
  delays: number[]
  /** Each frame as the whole picture, composed over the ones before it. The buffer is reused. */
  frames(): Generator<Uint8ClampedArray<ArrayBuffer>>
}

/**
 * A GIF's frames. Each frame may cover only part of the picture and says what to do with its
 * part before the next is drawn: keep it, clear it, or put back what was there before.
 */
export function readGif(bytes: Uint8Array): GifAnimation {
  const reader = new GifReader(bytes)
  const { width, height } = reader
  const count = reader.numFrames()
  const delays = Array.from({ length: count }, (_, i) => gifDelayMs(reader.frameInfo(i).delay))

  function* frames(): Generator<Uint8ClampedArray<ArrayBuffer>> {
    const screen = new Uint8ClampedArray(width * height * 4)
    let before: { x: number; y: number; width: number; height: number; disposal: number; saved: Uint8ClampedArray | null } | null = null
    for (let i = 0; i < count; i++) {
      if (before?.disposal === 2) clearRect(screen, width, before)
      else if (before?.disposal === 3 && before.saved) screen.set(before.saved)
      const info = reader.frameInfo(i)
      const saved = info.disposal === 3 ? screen.slice() : null
      reader.decodeAndBlitFrameRGBA(i, screen)
      yield screen
      before = { x: info.x, y: info.y, width: info.width, height: info.height, disposal: info.disposal, saved }
    }
  }

  return { width, height, count, delays, frames }
}

function clearRect(screen: Uint8ClampedArray, stride: number, r: { x: number; y: number; width: number; height: number }) {
  for (let y = r.y; y < r.y + r.height; y++) {
    const start = (y * stride + r.x) * 4
    screen.fill(0, start, start + r.width * 4)
  }
}

/**
 * How long each frame of an animation is shown, in milliseconds, for `seconds` at `fps`. Frame
 * edges are rounded where they fall in the whole, so rounding never adds up into drift. GIFs count
 * in hundredths of a second.
 */
export function frameDurations(seconds: number, fps: number, unit: number): number[] {
  const count = Math.max(1, Math.ceil(seconds * fps - 1e-6))
  const total = Math.max(unit, Math.round((seconds * 1000) / unit) * unit)
  const edge = (i: number) => Math.min(total, Math.round((i * 1000) / fps / unit) * unit)
  return Array.from({ length: count }, (_, i) => Math.max(20, (i === count - 1 ? total : edge(i + 1)) - edge(i)))
}

export interface AnimationWriter {
  add(frame: ImageData, durationMs: number): Promise<void>
  /** The finished file's parts */
  finish(): BlobPart[]
}

/** A GIF, each frame with its own palette of the colours the quality allows. */
export function gifWriter(quality: number): AnimationWriter {
  const gif = GIFEncoder({ initialCapacity: 1 << 20 })
  const colors = gifColors(quality)
  return {
    async add(frame, durationMs) {
      const palette = quantize(frame.data, colors)
      const index = applyPalette(frame.data, palette)
      gif.writeFrame(index, frame.width, frame.height, { palette, delay: durationMs, repeat: 0 })
    },
    finish() {
      gif.finish()
      return [gif.bytes()]
    }
  }
}

type WebpEncode = (data: ImageData, options: { quality: number }) => Promise<ArrayBuffer>

let webpEncode: Promise<WebpEncode> | null = null
function loadWebp(): Promise<WebpEncode> {
  webpEncode ??= import('@jsquash/webp').then(m => (data, options) => m.encode(data, options))
  return webpEncode
}

/** An animated WebP: each frame encoded as a still, then put together. */
export async function webpWriter(quality: number): Promise<AnimationWriter> {
  const encode = await loadWebp()
  const frames: AnimFrame[] = []
  let size = { width: 0, height: 0 }
  return {
    async add(frame, durationMs) {
      size = { width: frame.width, height: frame.height }
      frames.push({ chunks: frameChunks(new Uint8Array(await encode(frame, { quality }))), duration: durationMs })
    },
    finish() {
      return muxWebp(frames, size.width, size.height)
    }
  }
}

/** One frame as a still WebP, to show and to weigh. */
export async function webpStill(frame: ImageData, quality: number): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await (await loadWebp())(frame, { quality }))
}

export interface AnimFrame {
  /** The still's picture chunks (ALPH, VP8 or VP8L), each with its header and padding */
  chunks: Uint8Array
  /** Milliseconds */
  duration: number
}

const fourcc = (bytes: Uint8Array, at: number) => String.fromCharCode(bytes[at]!, bytes[at + 1]!, bytes[at + 2]!, bytes[at + 3]!)

/** The picture chunks of a still WebP, the part an animation frame carries. */
export function frameChunks(still: Uint8Array): Uint8Array {
  if (fourcc(still, 0) !== 'RIFF' || fourcc(still, 8) !== 'WEBP') throw new Error('not a WebP')
  const view = new DataView(still.buffer, still.byteOffset, still.byteLength)
  const kept: Uint8Array[] = []
  for (let at = 12; at + 8 <= still.length;) {
    const size = view.getUint32(at + 4, true)
    const end = Math.min(still.length, at + 8 + size + (size & 1))
    if (['ALPH', 'VP8 ', 'VP8L'].includes(fourcc(still, at))) kept.push(still.subarray(at, end))
    at = end
  }
  if (!kept.length) throw new Error('no picture in the WebP')
  return concat(kept)
}

/**
 * An animated WebP (RFC 9649): a VP8X header saying it's animated, an ANIM chunk to loop forever,
 * and one ANMF chunk per frame, each covering the whole picture and replacing the one before.
 */
export function muxWebp(frames: AnimFrame[], width: number, height: number): Uint8Array<ArrayBuffer>[] {
  const alpha = frames.some(f => fourcc(f.chunks, 0) === 'ALPH' || fourcc(f.chunks, 0) === 'VP8L')
  const vp8x = chunk('VP8X', [alpha ? 0x12 : 0x02, 0, 0, 0, ...u24(width - 1), ...u24(height - 1)])
  const anim = chunk('ANIM', [0, 0, 0, 0, 0, 0])
  const anmf = frames.map(f => chunk('ANMF', [...u24(0), ...u24(0), ...u24(width - 1), ...u24(height - 1), ...u24(f.duration), 0x02], f.chunks))
  const body = [vp8x, anim, ...anmf]
  const size = 4 + body.reduce((sum, c) => sum + c.length, 0)
  const head = new Uint8Array(12)
  head.set([0x52, 0x49, 0x46, 0x46], 0)
  new DataView(head.buffer).setUint32(4, size, true)
  head.set([0x57, 0x45, 0x42, 0x50], 8)
  return [head, ...body]
}

function u24(n: number): number[] {
  return [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff]
}

function chunk(name: string, header: number[], payload?: Uint8Array): Uint8Array<ArrayBuffer> {
  const size = header.length + (payload?.length ?? 0)
  const out = new Uint8Array(8 + size + (size & 1))
  for (let i = 0; i < 4; i++) out[i] = name.charCodeAt(i)
  new DataView(out.buffer).setUint32(4, size, true)
  out.set(header, 8)
  if (payload) out.set(payload, 8 + header.length)
  return out
}

function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}
