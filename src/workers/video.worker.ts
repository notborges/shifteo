import {
  ALL_FORMATS,
  BlobSource,
  BufferSource,
  BufferTarget,
  CanvasSink,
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
import { RESOLUTIONS, VIDEO_FORMATS, bitrateFor, codecOf, outputSize, type AudioInfo, type EncodePlan, type Resolution, type Support, type VideoFormat, type VideoInfo } from '@/app/video/plan'
import type { VideoErrorCode, VideoRequest, VideoResponse } from './video.types'

/*
 * Video runs here, off the page, with Mediabunny reading the file in pieces and the browser's own
 * encoders (WebCodecs) doing the work, on the graphics chip where there is one. One file is open at
 * a time. A preview encodes a second around the paused frame with the real settings; an export
 * writes the whole file to the browser's private storage on disk, so a big result never has to fit
 * in memory.
 */

class Failure extends Error {
  constructor(readonly code: VideoErrorCode, message?: string) {
    super(message ?? code)
  }
}

let input: Input | null = null
let sink: CanvasSink | null = null
let track: Awaited<ReturnType<Input['getPrimaryVideoTrack']>> = null
let duration = 0
/** What `open` found, for asking the encoders about this video's sizes. */
let opened: VideoInfo | null = null
/** Running conversions by request id, so they can be cancelled. */
const running = new Map<number, Conversion>()
let previewId: number | null = null

/** Frames for the screen are drawn no bigger than this on their long side. */
const FRAME_LONG_SIDE = 2560
const EXPORT_PREFIX = 'shifteo-export-'
/** The file this worker's last export went to, in the browser's private storage. */
let exportName: string | null = null

/**
 * Remove finished exports from the private storage: this worker's own when it's done with it, and
 * any a closed tab left behind more than an hour ago. Nothing is kept there for long.
 */
async function clearExports(own = true) {
  try {
    const root = await navigator.storage.getDirectory()
    const stale = Date.now() - 60 * 60 * 1000
    for await (const key of (root as unknown as { keys(): AsyncIterable<string> }).keys()) {
      if (!key.startsWith(EXPORT_PREFIX)) continue
      const made = Number(key.slice(EXPORT_PREFIX.length).split('-')[0])
      if ((own && key === exportName) || !(made > stale)) await root.removeEntry(key).catch(() => undefined)
    }
    if (own) exportName = null
  } catch {
    // No private storage here: exports were kept in memory.
  }
}

void clearExports(false)

function reply(message: VideoResponse, transfer: Transferable[] = []) {
  self.postMessage(message, { transfer })
}

async function open(file: File): Promise<VideoInfo> {
  close()
  const next = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  input = next
  if (!(await next.canRead())) throw new Failure('unreadable')
  const video = await next.getPrimaryVideoTrack()
  if (!video) throw new Failure('no-video')
  track = video

  const [width, height, codec, canDecode, hdr, format, fileDuration] = await Promise.all([
    video.getDisplayWidth(),
    video.getDisplayHeight(),
    video.getCodec(),
    video.canDecode(),
    video.hasHighDynamicRange().catch(() => false),
    next.getFormat(),
    next.computeDuration()
  ])
  duration = fileDuration
  const stats = await video.computePacketStats(120)
  const bitrate = (await video.getAverageBitrate().catch(() => null)) ?? (await video.computePacketStats(600)).averageBitrate

  const audioTrack = await next.getPrimaryAudioTrack()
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

  if (canDecode) {
    const long = Math.max(width, height)
    const k = Math.min(1, FRAME_LONG_SIDE / long)
    sink = new CanvasSink(video, { width: Math.round(width * k), height: Math.round(height * k), fit: 'fill', poolSize: 2 })
  }

  opened = {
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
  return opened
}

/** Ask the encoders, without encoding anything, whether they can make a size. Never throws. */
async function encodes(format: VideoFormat, size: { width: number; height: number }, fps: number): Promise<boolean> {
  const codec = codecOf(format)
  const bitrate = Math.max(100_000, bitrateFor(60, size.width, size.height, fps, codec))
  try {
    return await canEncodeVideo(codec, { ...size, quality: new Quality({ bitrate }), frameRate: Math.min(fps || 30, 120) })
  } catch {
    return false
  }
}

/**
 * What this device can make: for the open video, each format at each resolution; with nothing
 * open, each format at 1080p, which is enough to know whether it's there at all.
 */
async function support(): Promise<Support> {
  const info = opened ?? { width: 1920, height: 1080, fps: 30 }
  const sizes: Resolution[] = opened ? RESOLUTIONS : ['original']
  const video = Object.fromEntries(await Promise.all(VIDEO_FORMATS.map(async (format) => {
    const ok = await Promise.all(sizes.map(r => encodes(format, outputSize(info, r), info.fps)))
    return [format, sizes.filter((_, i) => ok[i])] as const
  }))) as Record<VideoFormat, Resolution[]>
  const [aac, opus] = await Promise.all((['aac', 'opus'] as const).map(c => canEncodeAudio(c, { quality: new Quality({ bitrate: 128_000 }) }).catch(() => false)))
  return { video, audio: { aac: !!aac, opus: !!opus } }
}

function close() {
  void clearExports()
  for (const conversion of running.values()) void conversion.cancel()
  running.clear()
  sink = null
  track = null
  opened = null
  input?.dispose()
  input = null
}

async function bitmapOf(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<ImageBitmap> {
  return createImageBitmap(canvas)
}

/** The original's frame at a time, for browsers that can't play the file themselves. */
async function frameAt(time: number): Promise<ImageBitmap | null> {
  if (!sink) throw new Failure('cant-decode')
  const wrapped = await sink.getCanvas(Math.max(0, time))
  return wrapped ? bitmapOf(wrapped.canvas) : null
}

/** Small frames spread across the whole video, for the timeline. */
async function strip(count: number, height: number): Promise<ImageBitmap[]> {
  if (!track || !sink) throw new Failure('cant-decode')
  const [w, h] = await Promise.all([track.getDisplayWidth(), track.getDisplayHeight()])
  const small = new CanvasSink(track, { width: Math.max(2, Math.round((w / h) * height)), height, fit: 'fill', poolSize: 0 })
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
  if (plan.copy) return {}
  return {
    codec: plan.videoCodec,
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

function trimOf(plan: EncodePlan) {
  const whole = plan.trim.start <= 0.001 && plan.trim.end >= duration - 0.001
  return whole ? undefined : { start: plan.trim.start, end: plan.trim.end }
}

async function convert(id: number, output: Output, plan: EncodePlan, options: { trim?: { start: number; end: number }; audio: ConversionAudioOptions; progress?: boolean }) {
  if (!input) throw new Failure('unreadable')
  const conversion = await Conversion.init({
    input,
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
    const reason = conversion.discardedTracks.find(d => d.track.type === 'video')?.reason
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
async function preview(id: number, time: number, plan: EncodePlan) {
  if (previewId !== null) await running.get(previewId)?.cancel()
  previewId = id
  const lead = 1
  const start = Math.max(0, time - lead)
  const end = Math.min(duration, Math.max(time + 0.1, start + 0.2))
  const target = new BufferTarget()
  const output = new Output({ format: outputFormat(plan), target })
  await convert(id, output, plan, { trim: { start, end }, audio: { discard: true } })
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
async function diskTarget(name: string): Promise<{ target: Target; finish: () => Promise<File> } | null> {
  try {
    const root = await navigator.storage.getDirectory()
    // One export at a time is kept; the last one goes when a new one starts.
    await clearExports()
    exportName = `${EXPORT_PREFIX}${Date.now()}-${name}`
    const handle = await root.getFileHandle(exportName, { create: true })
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

async function exportFile(id: number, plan: EncodePlan, name: string) {
  const mime = plan.container === 'webm' ? 'video/webm' : 'video/mp4'
  const disk = await diskTarget(name)
  const memory = disk ? null : new BufferTarget()
  const output = new Output({ format: outputFormat(plan), target: disk?.target ?? memory! })
  const conversion = await convert(id, output, plan, { trim: trimOf(plan), audio: audioOptions(plan), progress: true })
  const droppedAudio = plan.audio !== 'drop' && !conversion.utilizedTracks.some(t => t.type === 'audio')
  const made = disk ? await disk.finish() : new File([memory!.buffer!], name)
  return { file: new File([made], name, { type: mime }), droppedAudio }
}

function failureOf(error: unknown): { code: VideoErrorCode; message: string } {
  if (error instanceof ConversionCanceledError) return { code: 'cancelled', message: 'cancelled' }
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
        reply({ id, ok: true, value: await open(request.file) })
        break
      case 'support':
        reply({ id, ok: true, value: await support() })
        break
      case 'frame': {
        const frame = await frameAt(request.time)
        reply({ id, ok: true, value: frame }, frame ? [frame] : [])
        break
      }
      case 'strip': {
        const frames = await strip(request.count, request.height)
        reply({ id, ok: true, value: frames }, frames)
        break
      }
      case 'preview': {
        const result = await preview(id, request.time, request.plan)
        reply({ id, ok: true, value: result }, [result.frame])
        break
      }
      case 'export': {
        const result = await exportFile(id, request.plan, request.name)
        reply({ id, ok: true, value: result })
        break
      }
      case 'cancel':
        await running.get(request.target)?.cancel()
        reply({ id, ok: true, value: null })
        break
      case 'close':
        close()
        reply({ id, ok: true, value: null })
        break
    }
  } catch (error) {
    const { code, message } = failureOf(error)
    if (code !== 'cancelled') console.error('[Shifteo] Video', request.type, 'failed:', error)
    reply({ id, ok: false, error: message, code })
  }
}
