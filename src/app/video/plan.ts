/*
 * What a video export will be, worked out before anything is encoded: the picture size for a
 * resolution, the bitrate for a quality or a file size, and the file size to expect.
 */

export type VideoContainer = 'mp4' | 'webm'
export type VideoQualityMode = 'quality' | 'size' | 'copy'
/** The short side of the picture, so a phone's tall video at "720p" is 720 wide. */
export type Resolution = 'original' | 1080 | 720 | 480

export interface VideoSettings {
  format: VideoContainer
  /** 1–100 */
  quality: number
  qualityMode: VideoQualityMode
  /** Megabytes to stay under when qualityMode is 'size' */
  targetMB: number
  resolution: Resolution
  sound: boolean
}

export const DEFAULT_VIDEO_SETTINGS: VideoSettings = {
  format: 'mp4',
  quality: 60,
  qualityMode: 'quality',
  targetMB: 25,
  resolution: 'original',
  sound: true
}

export const RESOLUTIONS: Resolution[] = ['original', 1080, 720, 480]
export const TARGETS_MB = [10, 25, 50, 100]

/** What the worker found out about a file when it opened it. */
export interface VideoInfo {
  /** Seconds */
  duration: number
  /** As shown, after rotation */
  width: number
  height: number
  /** mediabunny's codec name: avc, hevc, vp9, av1… */
  codec: string | null
  canDecode: boolean
  /** Frames per second, measured from the first frames */
  fps: number
  hdr: boolean
  /** Bits per second, when the file says or it could be measured */
  videoBitrate: number | null
  audio: AudioInfo | null
  /** Name of the container, like MP4 or QuickTime */
  container: string
}

export interface AudioInfo {
  codec: string | null
  channels: number
  sampleRate: number
  bitrate: number | null
  canDecode: boolean
}

export interface Trim {
  start: number
  end: number
}

/** Everything the worker needs to make the file. */
export interface EncodePlan {
  container: VideoContainer
  /** Re-encode the picture, or copy it as it is. */
  copy: boolean
  videoCodec: 'avc' | 'vp9'
  width: number
  height: number
  /** Bits per second for the picture */
  videoBitrate: number
  audio: 'drop' | 'copy' | 'encode'
  audioCodec: 'aac' | 'opus'
  audioBitrate: number
  trim: Trim
}

const AUDIO_BITRATE = 128_000
/** Space for the container's own bookkeeping, and a margin for encoders that run over. */
const SIZE_MARGIN = 0.95

/** Codecs each container takes as they are, without re-encoding. */
const COPYABLE: Record<VideoContainer, { video: string[]; audio: string[] }> = {
  mp4: { video: ['avc', 'hevc'], audio: ['aac'] },
  webm: { video: ['vp8', 'vp9', 'av1'], audio: ['opus', 'vorbis'] }
}

export function canCopyVideo(info: VideoInfo, container: VideoContainer): boolean {
  return !!info.codec && COPYABLE[container].video.includes(info.codec)
}

function canCopyAudio(audio: AudioInfo, container: VideoContainer): boolean {
  return !!audio.codec && COPYABLE[container].audio.includes(audio.codec)
    && (audio.bitrate === null || audio.bitrate <= 320_000)
}

function even(n: number): number {
  return Math.max(2, Math.round(n / 2) * 2)
}

/** The picture size for a resolution. Never enlarges; both sides even, as encoders need. */
export function outputSize(info: Pick<VideoInfo, 'width' | 'height'>, resolution: Resolution): { width: number; height: number } {
  const short = Math.min(info.width, info.height)
  const k = resolution === 'original' || resolution >= short ? 1 : resolution / short
  return { width: even(info.width * k), height: even(info.height * k) }
}

/**
 * Bits per second for a quality from 1 to 100. Quality sets bits per pixel per frame, from very
 * soft to nearly untouched, on a curve so each step looks about as big as the last. Frame rate
 * counts for less than its share: at 60 fps each frame differs less from the one before.
 */
export function bitrateFor(quality: number, width: number, height: number, fps: number, container: VideoContainer): number {
  const q = Math.max(1, Math.min(100, quality))
  const bpp = 0.02 * 16 ** ((q - 1) / 99)
  const rate = Math.max(1, Math.min(fps || 30, 120))
  const bits = width * height * 30 * (rate / 30) ** 0.75 * bpp
  // VP9 needs about a third less than H.264 for the same picture.
  return Math.round(container === 'webm' ? bits * 0.7 : bits)
}

/** The lowest bitrate worth making: below this a picture of this size falls apart. */
export function floorBitrate(width: number, height: number, fps: number): number {
  return Math.round(width * height * Math.min(fps || 30, 60) * 0.006)
}

/** The picture's bitrate that lands the whole file under `targetBytes`, after the sound's share. */
export function bitrateForSize(targetBytes: number, seconds: number, audioBitrate: number): number {
  if (seconds <= 0) return 0
  return Math.max(0, Math.floor((targetBytes * 8 * SIZE_MARGIN) / seconds - audioBitrate))
}

/**
 * The most a size target spends on the picture: about what the original had, scaled to the new
 * size. A roomy target shouldn't make the file bigger than the one it came from.
 */
export function sizeCeiling(info: VideoInfo, size: { width: number; height: number }, container: VideoContainer): number {
  const high = bitrateFor(90, size.width, size.height, info.fps, container)
  return Math.min(high, sourceCeiling(info, size, container))
}

/** Codecs that pack a picture tighter than H.264 does, so re-encoding one needs more bits. */
const DENSE = new Set(['hevc', 'vp9', 'av1'])

/**
 * The bitrate past which re-encoding adds bytes and no detail: the original's own, scaled to the
 * new picture size, with room for H.264 needing more than the denser codecs.
 */
export function sourceCeiling(info: VideoInfo, size: { width: number; height: number }, container: VideoContainer): number {
  if (!info.videoBitrate) return Infinity
  const scaled = info.videoBitrate * ((size.width * size.height) / (info.width * info.height))
  const dense = info.codec && DENSE.has(info.codec)
  const factor = container === 'mp4' && dense ? 1.4 : container === 'webm' && !dense ? 0.8 : 1
  return Math.round(scaled * factor)
}

/** True when a size target is bigger than the export needs. */
export function targetRoomy(info: VideoInfo, settings: VideoSettings, trim: Trim): boolean {
  if (settings.qualityMode !== 'size') return false
  const size = outputSize(info, settings.resolution)
  const audio = audioOut(info, settings)
  return bitrateForSize(settings.targetMB * 1e6, Math.max(0.1, trim.end - trim.start), audio.bitrate) > sizeCeiling(info, size, settings.format)
}

/** The sound's bitrate in the output, for budgeting. */
function audioOut(info: VideoInfo, settings: VideoSettings): { mode: EncodePlan['audio']; bitrate: number } {
  const audio = info.audio
  if (!settings.sound || !audio) return { mode: 'drop', bitrate: 0 }
  if (canCopyAudio(audio, settings.format)) return { mode: 'copy', bitrate: audio.bitrate ?? AUDIO_BITRATE }
  return { mode: 'encode', bitrate: AUDIO_BITRATE }
}

export function planExport(info: VideoInfo, settings: VideoSettings, trim: Trim): EncodePlan {
  const copy = settings.qualityMode === 'copy' && canCopyVideo(info, settings.format)
  const size = copy ? { width: info.width, height: info.height } : outputSize(info, settings.resolution)
  const audio = audioOut(info, settings)
  const seconds = Math.max(0.1, trim.end - trim.start)
  const videoBitrate = copy
    ? (info.videoBitrate ?? 0)
    : settings.qualityMode === 'size'
      ? Math.min(
          sizeCeiling(info, size, settings.format),
          Math.max(floorBitrate(size.width, size.height, info.fps), bitrateForSize(settings.targetMB * 1e6, seconds, audio.bitrate))
        )
      : Math.min(sourceCeiling(info, size, settings.format), bitrateFor(settings.quality, size.width, size.height, info.fps, settings.format))
  return {
    container: settings.format,
    copy,
    videoCodec: settings.format === 'webm' ? 'vp9' : 'avc',
    ...size,
    videoBitrate,
    audio: audio.mode,
    audioCodec: settings.format === 'webm' ? 'opus' : 'aac',
    audioBitrate: audio.bitrate,
    trim: { start: trim.start, end: trim.end }
  }
}

/** The file size to expect, in bytes; null when it can't be told before making it. */
export function estimateBytes(plan: EncodePlan): number | null {
  if (plan.copy && !plan.videoBitrate) return null
  const seconds = Math.max(0, plan.trim.end - plan.trim.start)
  return Math.round(((plan.videoBitrate + plan.audioBitrate) * seconds) / 8 * 1.01)
}

/** True when a file size target can't be met without the picture falling apart. */
export function targetTooSmall(info: VideoInfo, settings: VideoSettings, trim: Trim): boolean {
  if (settings.qualityMode !== 'size') return false
  const size = outputSize(info, settings.resolution)
  const audio = audioOut(info, settings)
  const wanted = bitrateForSize(settings.targetMB * 1e6, Math.max(0.1, trim.end - trim.start), audio.bitrate)
  return wanted < floorBitrate(size.width, size.height, info.fps)
}

/**
 * A second try after a file came out over its target: the bitrate scaled by how far over it was,
 * with a little more off, since encoders overshoot by about the same share again.
 */
export function retryBitrate(plan: EncodePlan, gotBytes: number, targetBytes: number): number {
  const audioBytes = (plan.audioBitrate * (plan.trim.end - plan.trim.start)) / 8
  const share = Math.max(0.1, (targetBytes - audioBytes) / Math.max(1, gotBytes - audioBytes))
  return Math.round(plan.videoBitrate * share * 0.93)
}

export const VIDEO_EXTENSION: Record<VideoContainer, string> = { mp4: 'mp4', webm: 'webm' }
export const VIDEO_MIME: Record<VideoContainer, string> = { mp4: 'video/mp4', webm: 'video/webm' }

export function videoFilename(name: string, container: VideoContainer): string {
  const base = name.replace(/\.[^/.]+$/, '') || 'video'
  return `${base}.${VIDEO_EXTENSION[container]}`
}

const VIDEO_EXTENSIONS = /\.(mp4|m4v|mov|qt|webm|mkv)$/i

export function isVideoFile(file: File): boolean {
  return file.type.startsWith('video/') || VIDEO_EXTENSIONS.test(file.name)
}

export const VIDEO_ACCEPT = 'video/mp4,video/quicktime,video/webm,video/x-matroska,.mp4,.m4v,.mov,.webm,.mkv'

/** 83.4 → "1:23", 3725 → "1:02:05". Tenths when asked, for trimming. */
export function formatTime(seconds: number, tenths = false): string {
  const s = Math.max(0, seconds)
  const whole = tenths ? Math.floor(s) : Math.round(s)
  const h = Math.floor(whole / 3600)
  const m = Math.floor((whole % 3600) / 60)
  const sec = whole % 60
  const tail = tenths ? `.${Math.floor((s - whole) * 10)}` : ''
  const mm = h ? String(m).padStart(2, '0') : String(m)
  return `${h ? `${h}:` : ''}${mm}:${String(sec).padStart(2, '0')}${tail}`
}

export function normalizeVideoSettings(raw: Record<string, unknown> | null): VideoSettings {
  const s = { ...DEFAULT_VIDEO_SETTINGS }
  if (!raw) return s
  if (raw.format === 'mp4' || raw.format === 'webm') s.format = raw.format
  if (typeof raw.quality === 'number' && raw.quality >= 1 && raw.quality <= 100) s.quality = Math.round(raw.quality)
  if (raw.qualityMode === 'quality' || raw.qualityMode === 'size' || raw.qualityMode === 'copy') s.qualityMode = raw.qualityMode
  if (typeof raw.targetMB === 'number' && raw.targetMB > 0 && raw.targetMB <= 10_000) s.targetMB = raw.targetMB
  if (RESOLUTIONS.includes(raw.resolution as Resolution)) s.resolution = raw.resolution as Resolution
  if (typeof raw.sound === 'boolean') s.sound = raw.sound
  return s
}
