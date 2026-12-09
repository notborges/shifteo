import {
  ALL_FORMATS,
  BlobSource,
  BufferSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  Conversion,
  ConversionCanceledError,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
  StreamTarget,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
  type ConversionAudioOptions,
  type ConversionVideoOptions,
  type StreamTargetChunk,
  type Target
} from 'mediabunny'
import {
  ANIMATION_RESOLUTIONS,
  ENCODED_FORMATS,
  MAX_ANIMATION_AREA,
  VIDEO_MIME,
  VIDEO_RESOLUTIONS,
  bitrateFor,
  codecOf,
  outputSize,
  type AudioInfo,
  type EncodePlan,
  type Resolution,
  type Support,
  type VideoCodecOut,
  type VideoFormat,
  type VideoInfo
} from '@/app/video/plan'
import { frameDurations, gifWriter, isGifBytes, readGif, webpStill, webpWriter, type AnimationWriter } from './animation'
import type { OpenResult, PreviewResult, VideoErrorCode, VideoRequest, VideoResponse } from './video.types'

/*
 * Video runs here, off the page, with Mediabunny reading each file in pieces and the browser's own
 * encoders (WebCodecs) doing the work, on the graphics chip where there is one. Several clips can be
 * open; each request names the clip it's about. A preview encodes a second around the paused frame
 * with the real settings; an export writes the whole file to the browser's private storage on disk,
 * so a big result never has to fit in memory.
 */

class Failure extends Error {
  constructor(readonly code: VideoErrorCode, message?: string) {
    super(message ?? code)
  }
}

type Track = NonNullable<Awaited<ReturnType<Input['getPrimaryVideoTrack']>>>

interface Clip {
  input: Input
  track: Track
  info: VideoInfo
  /** The file its last export went to, in the private storage */
  exportName: string | null
}

const clips = new Map<string, Clip>()
/** Frames for the screen come from one clip at a time: a sink holds full-size canvases. */
let sink: { clip: string; sink: CanvasSink } | null = null
/** Running conversions and animations by request id, so they can be cancelled. */
const running = new Map<number, { cancel(): Promise<void> }>()
let previewId: number | null = null

/** Frames for the screen are drawn no bigger than this on their long side. */
const FRAME_LONG_SIDE = 2560
const EXPORT_PREFIX = 'shifteo-export-'

function clipOf(id: string): Clip {
  const clip = clips.get(id)
  if (!clip) throw new Failure('unreadable', 'clip not open')
  return clip
}

async function storage() {
  return navigator.storage.getDirectory()
}

/** Remove one export from the private storage. */
async function removeExport(name: string | null) {
  if (!name) return
  try {
    await (await storage()).removeEntry(name)
  } catch {
    // Already gone, or no private storage here.
  }
}

/** Exports a closed tab left behind more than an hour ago. Nothing is kept there for long. */
async function clearStale() {
  try {
    const root = await storage()
    const stale = Date.now() - 60 * 60 * 1000
    for await (const key of (root as unknown as { keys(): AsyncIterable<string> }).keys()) {
      if (!key.startsWith(EXPORT_PREFIX)) continue
      const made = Number(key.slice(EXPORT_PREFIX.length).split('-')[0])
      if (!(made > stale)) await root.removeEntry(key).catch(() => undefined)
    }
  } catch {
    // No private storage here: exports were kept in memory.
  }
}

void clearStale()

function reply(message: VideoResponse, transfer: Transferable[] = []) {
  self.postMessage(message, { transfer })
}

async function open(id: string, file: File): Promise<OpenResult> {
  close(id)
  const head = new Uint8Array(await file.slice(0, 6).arrayBuffer())
  // A GIF is made into a video first, so everything else works on it as on any video.
  const gif = isGifBytes(head) ? await gifToVideo(file) : null
  const input = new Input({ source: new BlobSource(gif?.video ?? file), formats: ALL_FORMATS })
  try {
    if (!(await input.canRead())) throw new Failure('unreadable')
    const video = await input.getPrimaryVideoTrack()
    if (!video) throw new Failure('no-video')

    const [width, height, codec, canDecode, hdr, format, duration] = await Promise.all([
      video.getDisplayWidth(),
      video.getDisplayHeight(),
      video.getCodec(),
      video.canDecode(),
      video.hasHighDynamicRange().catch(() => false),
      input.getFormat(),
      input.computeDuration()
    ])
    const stats = await video.computePacketStats(120)
    const bitrate = (await video.getAverageBitrate().catch(() => null)) ?? (await video.computePacketStats(600)).averageBitrate

    const audioTrack = await input.getPrimaryAudioTrack()
    let audio: AudioInfo | null = null
    if (audioTrack) {
      const [aCodec, channels, sampleRate, aDecode] = await Promise.all([
        audioTrack.getCodec(),
        audioTrack.getNumberOfChannels(),
        audioTrack.getSampleRate(),
        audioTrack.canDecode()
      ])
      const aBitrate = (await audioTrack.getAverageBitrate().catch(() => null)) ?? (await audioTrack.computePacketStats(400)).averageBitrate
      audio = { codec: aCodec, channels, sampleRate, bitrate: aBitrate || null, canDecode: aDecode }
    }

    const info: VideoInfo = {
      duration,
      width,
      height,
      codec,
      canDecode,
      fps: Math.round((stats.averagePacketRate || 30) * 100) / 100,
      hdr,
      videoBitrate: bitrate || null,
      audio,
      container: format.name
    }
    if (gif) {
      Object.assign(info, {
        codec: 'gif',
        container: 'GIF',
        fps: Math.round((gif.frames / Math.max(0.01, duration)) * 100) / 100,
        videoBitrate: Math.round((file.size * 8) / Math.max(0.01, duration))
      })
    }
    clips.set(id, { input, track: video, info, exportName: null })
    return { info, proxy: gif?.video ?? null }
  } catch (error) {
    input.dispose()
    throw error
  }
}

/**
 * A GIF as a video, nearly as sharp as the GIF itself: each frame drawn over white (video has no
 * see-through parts) and held for as long as the GIF holds it.
 */
async function gifToVideo(file: File): Promise<{ video: Blob; frames: number }> {
  let gif
  try {
    gif = readGif(new Uint8Array(await file.arrayBuffer()))
  } catch {
    throw new Failure('unreadable')
  }
  if (!gif.count || !gif.width || !gif.height) throw new Failure('unreadable')
  const size = outputSize(gif, 'original')
  const duration = gif.delays.reduce((a, b) => a + b, 0) / 1000
  const fps = gif.count / Math.max(0.01, duration)
  let codec: VideoCodecOut | 'vp8' | null = null
  for (const c of ['avc', 'vp9', 'vp8'] as const) {
    if (await canEncodeVideo(c, { ...size, bitrate: 1e6 }).catch(() => false)) {
      codec = c
      break
    }
  }
  if (!codec) throw new Failure('cant-encode')

  const canvas = new OffscreenCanvas(size.width, size.height)
  const ctx = canvas.getContext('2d')!
  const layer = new OffscreenCanvas(gif.width, gif.height)
  const layerCtx = layer.getContext('2d')!
  const target = new BufferTarget()
  const output = new Output({ format: codec === 'avc' ? new Mp4OutputFormat() : new WebMOutputFormat(), target })
  const bitrate = Math.max(2e6, bitrateFor(95, size.width, size.height, Math.min(fps, 60), codec === 'vp8' ? 'avc' : codec))
  // A key frame every second keeps moving around the clip quick.
  const source = new CanvasSource(canvas, { codec, bitrate: new Quality({ bitrate }), keyFrameInterval: 1 })
  output.addVideoTrack(source)
  await output.start()
  let at = 0
  let i = 0
  for (const rgba of gif.frames()) {
    layerCtx.putImageData(new ImageData(rgba, gif.width, gif.height), 0, 0)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, size.width, size.height)
    ctx.drawImage(layer, 0, 0, size.width, size.height)
    const d = gif.delays[i++]!
    await source.add(at / 1000, d / 1000)
    at += d
  }
  source.close()
  await output.finalize()
  if (!target.buffer) throw new Failure('failed')
  return { video: new Blob([target.buffer], { type: codec === 'avc' ? 'video/mp4' : 'video/webm' }), frames: gif.count }
}

/** The full-size frame source for a clip, made when it's first needed; the last clip's goes. */
function sinkFor(id: string): CanvasSink {
  const clip = clipOf(id)
  if (!clip.info.canDecode) throw new Failure('cant-decode')
  if (sink?.clip !== id) {
    const { width, height } = clip.info
    const k = Math.min(1, FRAME_LONG_SIDE / Math.max(width, height))
    sink = { clip: id, sink: new CanvasSink(clip.track, { width: Math.round(width * k), height: Math.round(height * k), fit: 'fill', poolSize: 2 }) }
  }
  return sink.sink
}

/** Ask the encoders, without encoding anything, whether they can make a size. Never throws. */
async function encodes(format: VideoFormat, size: { width: number; height: number }, fps: number): Promise<boolean> {
  const codec = codecOf(format) as VideoCodecOut
  const bitrate = Math.max(100_000, bitrateFor(60, size.width, size.height, fps, codec))
  try {
    return await canEncodeVideo(codec, { ...size, quality: new Quality({ bitrate }), frameRate: Math.min(fps || 30, 120) })
  } catch {
    return false
  }
}

/**
 * What this device can make: for a clip, each format at each resolution; with none named, each
 * format at 1080p, which is enough to know whether it's there at all.
 */
async function support(id?: string): Promise<Support> {
  const opened = id ? clipOf(id).info : null
  const info = opened ?? { width: 1920, height: 1080, fps: 30 }
  const sizes: Resolution[] = opened ? VIDEO_RESOLUTIONS : ['original']
  const video = Object.fromEntries(await Promise.all(ENCODED_FORMATS.map(async (format) => {
    const ok = await Promise.all(sizes.map(r => encodes(format, outputSize(info, r), info.fps)))
    return [format, sizes.filter((_, i) => ok[i])] as const
  }))) as Record<VideoFormat, Resolution[]>
  // Animations need no encoder, only memory: they're offered up to a size that's sensible to send.
  const animation = opened
    ? ANIMATION_RESOLUTIONS.filter((r) => {
        const size = outputSize(info, r)
        return size.width * size.height <= MAX_ANIMATION_AREA
      })
    : ANIMATION_RESOLUTIONS
  video.gif = animation
  video.webp = animation
  // Sound alone needs no picture encoder; whether its sound can be made is in `audio`.
  video.m4a = ['original']
  const [aac, opus] = await Promise.all((['aac', 'opus'] as const).map(c => canEncodeAudio(c, { quality: new Quality({ bitrate: 128_000 }) }).catch(() => false)))
  return { video, audio: { aac: !!aac, opus: !!opus } }
}

/** Let go of a clip, and of its export; with none named, of every clip. */
function close(id?: string) {
  for (const key of id ? [id] : [...clips.keys()]) {
    const clip = clips.get(key)
    if (!clip) continue
    void removeExport(clip.exportName)
    clip.input.dispose()
    clips.delete(key)
    if (sink?.clip === key) sink = null
  }
  if (!id) {
    for (const conversion of running.values()) void conversion.cancel()
    running.clear()
  }
}

async function bitmapOf(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<ImageBitmap> {
  return createImageBitmap(canvas)
}

/** The original's frame at a time, for browsers that can't play the file themselves. */
async function frameAt(id: string, time: number): Promise<ImageBitmap | null> {
  const wrapped = await sinkFor(id).getCanvas(Math.max(0, time))
  return wrapped ? bitmapOf(wrapped.canvas) : null
}

/** Small frames spread across the whole video, for the timeline and the tray. */
async function strip(id: string, count: number, height: number): Promise<ImageBitmap[]> {
  const clip = clipOf(id)
  if (!clip.info.canDecode) throw new Failure('cant-decode')
  const { width: w, height: h, duration } = clip.info
  const small = new CanvasSink(clip.track, { width: Math.max(2, Math.round((w / h) * height)), height, fit: 'fill', poolSize: 0 })
  const times = Array.from({ length: count }, (_, i) => (duration * (i + 0.5)) / count)
  const frames: ImageBitmap[] = []
  for await (const wrapped of small.canvasesAtTimestamps(times)) {
    if (wrapped) frames.push(await bitmapOf(wrapped.canvas))
  }
  return frames
}

function outputFormat(plan: EncodePlan) {
  return plan.container === 'webm' ? new WebMOutputFormat() : new Mp4OutputFormat()
}

function videoOptions(plan: EncodePlan): ConversionVideoOptions {
  if (plan.container === 'm4a') return { discard: true }
  if (plan.copy) return {}
  return {
    codec: plan.videoCodec as VideoCodecOut,
    width: plan.width,
    height: plan.height,
    fit: 'fill',
    quality: new Quality({ bitrate: plan.videoBitrate, bitrateMode: 'variable' }),
    // Turned phone videos are drawn upright, so every player shows them the right way up.
    allowTransformationMetadata: false,
    forceTranscode: true
  }
}

/** The page has already chosen the sound's codec from what this device can make; see `audioOut`. */
function audioOptions(plan: EncodePlan): ConversionAudioOptions {
  if (plan.audio === 'drop') return { discard: true }
  if (plan.audio === 'copy') return {}
  return { codec: plan.audioCodec, quality: new Quality({ bitrate: plan.audioBitrate }), forceTranscode: true }
}

function trimOf(plan: EncodePlan, duration: number) {
  const whole = plan.trim.start <= 0.001 && plan.trim.end >= duration - 0.001
  return whole ? undefined : { start: plan.trim.start, end: plan.trim.end }
}

async function convert(id: number, clip: Clip, output: Output, plan: EncodePlan, options: { trim?: { start: number; end: number }; audio: ConversionAudioOptions; progress?: boolean }) {
  const conversion = await Conversion.init({
    input: clip.input,
    output,
    tracks: 'primary',
    video: videoOptions(plan),
    audio: options.audio,
    trim: options.trim,
    // Nothing from the original's metadata (place, device, dates, titles) goes into the new file.
    tags: {},
    showWarnings: false
  })
  if (!conversion.isValid) {
    // For sound alone, it's the sound that couldn't be made.
    const kind = plan.container === 'm4a' ? 'audio' : 'video'
    const reason = conversion.discardedTracks.find(d => d.track.type === kind)?.reason
    throw new Failure(reason === 'undecodable_source_codec' ? 'cant-decode' : 'cant-encode', reason)
  }
  if (options.progress) {
    let last = 0
    conversion.onProgress = (p) => {
      // A message per frame would flood the page; a step of a tenth of a percent is plenty.
      if (p - last < 0.001 && p < 1) return
      last = p
      reply({ id, progress: p })
    }
  }
  running.set(id, conversion)
  try {
    await conversion.execute()
  } finally {
    running.delete(id)
  }
  return conversion
}

/**
 * The paused frame as the export would make it: a second before it is encoded too, so the
 * encoder has settled into its rate the way it will have in the real file.
 */
async function preview(id: number, clipId: string, time: number, plan: EncodePlan): Promise<PreviewResult> {
  if (previewId !== null) await running.get(previewId)?.cancel()
  previewId = id
  const clip = clipOf(clipId)
  if (plan.frameRate) {
    try {
      return await previewAnimation(clip, time, plan)
    } finally {
      if (previewId === id) previewId = null
    }
  }
  const lead = 1
  const start = Math.max(0, time - lead)
  const end = Math.min(clip.info.duration, Math.max(time + 0.1, start + 0.2))
  const target = new BufferTarget()
  const output = new Output({ format: outputFormat(plan), target })
  await convert(id, clip, output, plan, { trim: { start, end }, audio: { discard: true } })
  if (!target.buffer) throw new Failure('failed')

  const made = new Input({ source: new BufferSource(target.buffer), formats: ALL_FORMATS })
  try {
    const madeTrack = await made.getPrimaryVideoTrack()
    if (!madeTrack) throw new Failure('failed')
    const first = await madeTrack.getFirstTimestamp()
    const wrapped = await new CanvasSink(madeTrack).getCanvas(first + (time - start))
    if (!wrapped) throw new Failure('failed')
    return { frame: await bitmapOf(wrapped.canvas), time }
  } finally {
    made.dispose()
    if (previewId === id) previewId = null
  }
}

/** A file in the browser's private storage, written in place as the muxer goes. */
async function diskTarget(clip: Clip, name: string): Promise<{ target: Target; finish: () => Promise<File> } | null> {
  try {
    const root = await storage()
    // One export per clip is kept; its last one goes when a new one starts.
    await removeExport(clip.exportName)
    clip.exportName = `${EXPORT_PREFIX}${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${name}`
    const handle = await root.getFileHandle(clip.exportName, { create: true })
    const access = await handle.createSyncAccessHandle()
    const writable = new WritableStream<StreamTargetChunk>({
      write(chunk) {
        access.write(chunk.data, { at: chunk.position })
      },
      close() {
        access.flush()
        access.close()
      },
      abort() {
        access.close()
      }
    })
    return {
      target: new StreamTarget(writable, { chunked: true, chunkSize: 4 * 1024 * 1024 }),
      finish: async () => {
        const file = await handle.getFile()
        return new File([file], name, { type: file.type })
      }
    }
  } catch (error) {
    console.warn('[Shifteo] No private storage for the export; keeping it in memory', error)
    return null
  }
}

/** A frame of a clip at the plan's size, as pixels. */
function pixelsOf(canvas: HTMLCanvasElement | OffscreenCanvas, width: number, height: number): ImageData {
  return (canvas as OffscreenCanvas).getContext('2d')!.getImageData(0, 0, width, height)
}

/** The paused frame as it will look in the GIF or WebP, and what it weighs there. */
async function previewAnimation(clip: Clip, time: number, plan: EncodePlan): Promise<PreviewResult> {
  if (!clip.info.canDecode) throw new Failure('cant-decode')
  const sink = new CanvasSink(clip.track, { width: plan.width, height: plan.height, fit: 'fill', poolSize: 0 })
  const wrapped = await sink.getCanvas(Math.max(0, time))
  if (!wrapped) throw new Failure('failed')
  const pixels = pixelsOf(wrapped.canvas, plan.width, plan.height)
  let file: Blob
  if (plan.container === 'gif') {
    const writer = gifWriter(plan.quality)
    await writer.add(pixels, 100)
    file = new Blob(writer.finish(), { type: 'image/gif' })
  } else {
    file = new Blob([await webpStill(pixels, plan.quality)], { type: 'image/webp' })
  }
  return { frame: await createImageBitmap(file), time, bytes: file.size }
}

/** A GIF or animated WebP, made from frames taken from the clip at the plan's rate. */
async function exportAnimation(id: number, clip: Clip, plan: EncodePlan, name: string) {
  if (!clip.info.canDecode) throw new Failure('cant-decode')
  const { width, height, frameRate } = plan
  const seconds = Math.max(0.05, plan.trim.end - plan.trim.start)
  const durations = frameDurations(seconds, frameRate, plan.container === 'gif' ? 10 : 1)
  const times = durations.map((_, i) => plan.trim.start + i / frameRate)
  const sink = new CanvasSink(clip.track, { width, height, fit: 'fill', poolSize: 1 })
  const writer: AnimationWriter = plan.container === 'gif' ? gifWriter(plan.quality) : await webpWriter(plan.quality)
  let cancelled = false
  running.set(id, { cancel: async () => { cancelled = true } })
  try {
    let i = 0
    let last: ImageData | null = null
    let reported = 0
    for await (const wrapped of sink.canvasesAtTimestamps(times)) {
      if (cancelled) throw new Failure('cancelled')
      const pixels: ImageData | null = wrapped ? pixelsOf(wrapped.canvas, width, height) : last
      if (pixels) await writer.add(pixels, durations[i]!)
      last = pixels
      i++
      const p = i / durations.length
      if (p - reported >= 0.005 || i === durations.length) {
        reported = p
        reply({ id, progress: p })
      }
    }
  } finally {
    running.delete(id)
  }
  return { file: new File(writer.finish(), name, { type: VIDEO_MIME[plan.container] }), droppedAudio: false }
}

async function exportFile(id: number, clipId: string, plan: EncodePlan, name: string) {
  const clip = clipOf(clipId)
  if (plan.frameRate) return exportAnimation(id, clip, plan, name)
  const mime = VIDEO_MIME[plan.container]
  const disk = await diskTarget(clip, name)
  const memory = disk ? null : new BufferTarget()
  const output = new Output({ format: outputFormat(plan), target: disk?.target ?? memory! })
  const conversion = await convert(id, clip, output, plan, { trim: trimOf(plan, clip.info.duration), audio: audioOptions(plan), progress: true })
  const droppedAudio = plan.audio !== 'drop' && !conversion.utilizedTracks.some(t => t.type === 'audio')
  const made = disk ? await disk.finish() : new File([memory!.buffer!], name)
  return { file: new File([made], name, { type: mime }), droppedAudio }
}

function failureOf(error: unknown): { code: VideoErrorCode; message: string } {
  if (error instanceof ConversionCanceledError) return { code: 'cancelled', message: 'cancelled' }
  if (error instanceof Failure && error.code === 'cancelled') return { code: 'cancelled', message: 'cancelled' }
  if (error instanceof Failure) return { code: error.code, message: error.message }
  const message = error instanceof Error ? error.message : String(error)
  return { code: /decod/i.test(message) ? 'cant-decode' : /encod/i.test(message) ? 'cant-encode' : 'failed', message }
}

self.onmessage = async (event: MessageEvent<VideoRequest>) => {
  const request = event.data
  const { id } = request
  try {
    switch (request.type) {
      case 'open':
        reply({ id, ok: true, value: await open(request.clip, request.file) })
        break
      case 'support':
        reply({ id, ok: true, value: await support(request.clip) })
        break
      case 'frame': {
        const frame = await frameAt(request.clip, request.time)
        reply({ id, ok: true, value: frame }, frame ? [frame] : [])
        break
      }
      case 'strip': {
        const frames = await strip(request.clip, request.count, request.height)
        reply({ id, ok: true, value: frames }, frames)
        break
      }
      case 'preview': {
        const result = await preview(id, request.clip, request.time, request.plan)
        reply({ id, ok: true, value: result }, [result.frame])
        break
      }
      case 'export': {
        const result = await exportFile(id, request.clip, request.plan, request.name)
        reply({ id, ok: true, value: result })
        break
      }
      case 'cancel':
        await running.get(request.target)?.cancel()
        reply({ id, ok: true, value: null })
        break
      case 'close':
        close(request.clip)
        reply({ id, ok: true, value: null })
        break
    }
  } catch (error) {
    const { code, message } = failureOf(error)
    if (code !== 'cancelled') console.error('[Shifteo] Video', request.type, 'failed:', error)
    reply({ id, ok: false, error: message, code })
  }
}
