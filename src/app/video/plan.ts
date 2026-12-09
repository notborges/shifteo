/*
 * What a video export will be, worked out before anything is encoded: the picture size for a
 * resolution, the bitrate for a quality or a file size, and the file size to expect.
 */

export type VideoContainer = 'mp4' | 'webm' | 'gif' | 'webp' | 'm4a'
/** What the person picks: a container and the picture codec that goes in it. */
export type VideoFormat = 'mp4' | 'hevc' | 'webm' | 'gif' | 'webp' | 'm4a'
/** Moving images with no sound, made frame by frame here instead of by a video encoder. */
export type AnimationFormat = 'gif' | 'webp'
export type VideoCodecOut = 'avc' | 'hevc' | 'vp9'
/** `none`: only the sound is kept */
export type OutputCodec = VideoCodecOut | AnimationFormat | 'none'
export type VideoQualityMode = 'quality' | 'size' | 'copy'
/** The short side of the picture, so a phone's tall video at "720p" is 720 wide. */
export type Resolution = 'original' | 1080 | 720 | 480 | 360 | 240

export interface VideoSettings {
  format: VideoFormat
  /** 1–100 */
  quality: number
  qualityMode: VideoQualityMode
  /** Megabytes to stay under when qualityMode is 'size' */
  targetMB: number
  resolution: Resolution
  sound: boolean
  /** An animation's size, kept apart: a GIF is made much smaller than a video. */
  animResolution: Resolution
  /** An animation's frames per second */
  frameRate: number
}

export const DEFAULT_VIDEO_SETTINGS: VideoSettings = {
  format: 'mp4',
  quality: 60,
  qualityMode: 'quality',
  targetMB: 25,
  resolution: 'original',
  sound: true,
  animResolution: 360,
  frameRate: 15
}

/** Every resolution, biggest first */
export const RESOLUTIONS: Resolution[] = ['original', 1080, 720, 480, 360, 240]
export const VIDEO_RESOLUTIONS: Resolution[] = ['original', 1080, 720, 480]
export const ANIMATION_RESOLUTIONS: Resolution[] = ['original', 480, 360, 240]
export const FRAME_RATES = [10, 15, 24]
/** In the order they're offered, and fallen back to. */
export const VIDEO_FORMATS: VideoFormat[] = ['mp4', 'hevc', 'webm', 'gif', 'webp', 'm4a']
/** The formats made by the device's video encoders, which it may not have. */
export const ENCODED_FORMATS: VideoFormat[] = ['mp4', 'hevc', 'webm']
/**
 * The most pixels an animation's frame may have. Animations are made frame by frame in memory and
 * a GIF of a big picture weighs far more than anyone wants to send.
 */
export const MAX_ANIMATION_AREA = 1280 * 720

export function isAnimation(format: VideoFormat): format is AnimationFormat {
  return format === 'gif' || format === 'webp'
}

/** Only the sound, as an M4A. */
export function isSoundOnly(format: VideoFormat): boolean {
  return format === 'm4a'
}

/** Made without the device's video encoders */
export function isExtra(format: VideoFormat): boolean {
  return isAnimation(format) || isSoundOnly(format)
}

/** The sound's bitrate for a quality from 1 to 100: 32 kbps to 256 kbps, 112 kbps at 60. */
export function soundBitrate(quality: number): number {
  const q = Math.max(1, Math.min(100, quality))
  return Math.round((32_000 * 2 ** ((q / 100) * 3)) / 16_000) * 16_000
}

/** The resolutions offered for a format. */
export function resolutionsOf(format: VideoFormat): Resolution[] {
  return isAnimation(format) ? ANIMATION_RESOLUTIONS : VIDEO_RESOLUTIONS
}

/** The resolution chosen for the format on screen. */
export function wantedResolution(settings: VideoSettings): Resolution {
  return isAnimation(settings.format) ? settings.animResolution : settings.resolution
}

/** The settings with the resolution for their format set to `r`. */
export function withResolution(settings: VideoSettings, r: Resolution): VideoSettings {
  return isAnimation(settings.format) ? { ...settings, animResolution: r } : { ...settings, resolution: r }
}

/** The change that picks resolution `r` for the format on screen. */
export function resolutionChange(settings: VideoSettings, r: Resolution): Partial<VideoSettings> {
  return isAnimation(settings.format) ? { animResolution: r } : { resolution: r }
}

export function containerOf(format: VideoFormat): VideoContainer {
  if (isAnimation(format) || format === 'm4a') return format
  return format === 'webm' ? 'webm' : 'mp4'
}

export function codecOf(format: VideoFormat): OutputCodec {
  if (isAnimation(format)) return format
  if (format === 'm4a') return 'none'
  return format === 'webm' ? 'vp9' : format === 'hevc' ? 'hevc' : 'avc'
}

/** Colours in each frame of a GIF for a quality from 1 to 100. */
export function gifColors(quality: number): number {
  const q = Math.max(1, Math.min(100, quality))
  return Math.round(16 + ((q - 1) / 99) * 240)
}

/** What this device's encoders can make, found out by asking them. */
export interface Support {
  /** For each format, the resolutions it can be made at for the open video; empty when it can't be made at all. */
  video: Record<VideoFormat, Resolution[]>
  audio: { aac: boolean; opus: boolean }
}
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

/** Why the sound isn't what the format would normally have. */
export type AudioReason = 'opus-in-mp4' | 'cant-encode' | 'cant-decode' | null

/** Everything the worker needs to make the file. */
export interface EncodePlan {
  container: VideoContainer
  /** Re-encode the picture, or copy it as it is. */
  copy: boolean
  videoCodec: OutputCodec
  width: number
  height: number
  /** Bits per second for the picture */
  videoBitrate: number
  /** An animation's frames per second; 0 for video */
  frameRate: number
  /** An animation's quality, 1–100: colours for a GIF, the encoder's quality for WebP */
  quality: number
  audio: 'drop' | 'copy' | 'encode'
  audioCodec: 'aac' | 'opus'
  audioBitrate: number
  audioReason: AudioReason
  trim: Trim
}

const AUDIO_BITRATE = 128_000
/** Space for the container's own bookkeeping, and a margin for encoders that run over. */
const SIZE_MARGIN = 0.95

/** Codecs each container takes as they are, without re-encoding. */
const COPYABLE: Record<VideoContainer, { video: string[]; audio: string[] }> = {
  mp4: { video: ['avc', 'hevc'], audio: ['aac'] },
  webm: { video: ['vp8', 'vp9', 'av1'], audio: ['opus', 'vorbis'] },
  gif: { video: [], audio: [] },
  webp: { video: [], audio: [] },
  m4a: { video: [], audio: ['aac'] }
}

export function canCopyVideo(info: VideoInfo, format: VideoFormat): boolean {
  return !!info.codec && COPYABLE[containerOf(format)].video.includes(info.codec)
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

const CODEC_EFFICIENCY: Record<OutputCodec, number> = { avc: 1, vp9: 0.7, hevc: 0.65, gif: 1, webp: 1, none: 1 }

/**
 * Bits per second for a quality from 1 to 100. Quality sets bits per pixel per frame, from very
 * soft to nearly untouched, on a curve so each step looks about as big as the last. Frame rate
 * counts for less than its share: at 60 fps each frame differs less from the one before.
 */
export function bitrateFor(quality: number, width: number, height: number, fps: number, codec: OutputCodec): number {
  const q = Math.max(1, Math.min(100, quality))
  const bpp = 0.02 * 16 ** ((q - 1) / 99)
  const rate = Math.max(1, Math.min(fps || 30, 120))
  const bits = width * height * 30 * (rate / 30) ** 0.75 * bpp
  // VP9 and HEVC need about a third less than H.264 for the same picture.
  return Math.round(bits * CODEC_EFFICIENCY[codec])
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
export function sizeCeiling(info: VideoInfo, size: { width: number; height: number }, codec: OutputCodec): number {
  const high = bitrateFor(90, size.width, size.height, info.fps, codec)
  return Math.min(high, sourceCeiling(info, size, codec))
}

/** Codecs that pack a picture tighter than H.264 does, so re-encoding one needs more bits. */
const DENSE = new Set(['hevc', 'vp9', 'av1'])

/**
 * The bitrate past which re-encoding adds bytes and no detail: the original's own, scaled to the
 * new picture size, with room for H.264 needing more than the denser codecs.
 */
export function sourceCeiling(info: VideoInfo, size: { width: number; height: number }, codec: OutputCodec): number {
  if (!info.videoBitrate) return Infinity
  const scaled = info.videoBitrate * ((size.width * size.height) / (info.width * info.height))
  const denseIn = !!info.codec && DENSE.has(info.codec)
  const denseOut = DENSE.has(codec)
  const factor = denseIn && !denseOut ? 1.4 : !denseIn && denseOut ? 0.8 : 1
  return Math.round(scaled * factor)
}

/** True when a size target is bigger than the export needs. */
export function targetRoomy(info: VideoInfo, settings: VideoSettings, trim: Trim, support?: Support | null): boolean {
  if (settings.qualityMode !== 'size' || isExtra(settings.format)) return false
  const size = outputSize(info, settings.resolution)
  const audio = audioOut(info, settings, support)
  return bitrateForSize(settings.targetMB * 1e6, Math.max(0.1, trim.end - trim.start), audio.bitrate) > sizeCeiling(info, size, codecOf(settings.format))
}

interface AudioOut {
  mode: EncodePlan['audio']
  codec: EncodePlan['audioCodec']
  bitrate: number
  reason: AudioReason
}

/**
 * What happens to the sound: copied when the container takes it, made in the container's own
 * codec when the device can, Opus in an MP4 when it can't make AAC (Firefox), or left out.
 * Without `support` the device is taken to make everything.
 */
function audioOut(info: VideoInfo, settings: VideoSettings, support?: Support | null): AudioOut {
  const audio = info.audio
  const container = containerOf(settings.format)
  const native = container === 'webm' ? 'opus' : 'aac'
  const silent = (reason: AudioReason): AudioOut => ({ mode: 'drop', codec: native, bitrate: 0, reason })
  if (!settings.sound || !audio) return silent(null)
  if (canCopyAudio(audio, container)) return { mode: 'copy', codec: native, bitrate: audio.bitrate ?? AUDIO_BITRATE, reason: null }
  if (!audio.canDecode) return silent('cant-decode')
  if (!support || support.audio[native]) return { mode: 'encode', codec: native, bitrate: AUDIO_BITRATE, reason: null }
  if (container === 'mp4' && support.audio.opus) return { mode: 'encode', codec: 'opus', bitrate: AUDIO_BITRATE, reason: 'opus-in-mp4' }
  return silent('cant-encode')
}

export function planExport(info: VideoInfo, settings: VideoSettings, trim: Trim, support?: Support | null): EncodePlan {
  if (isAnimation(settings.format)) return planAnimation(info, settings, trim)
  if (isSoundOnly(settings.format)) return planSound(info, settings, trim, support)
  const codec = codecOf(settings.format)
  const copy = settings.qualityMode === 'copy' && canCopyVideo(info, settings.format)
  const size = copy ? { width: info.width, height: info.height } : outputSize(info, settings.resolution)
  const audio = audioOut(info, settings, support)
  const seconds = Math.max(0.1, trim.end - trim.start)
  const videoBitrate = copy
    ? (info.videoBitrate ?? 0)
    : settings.qualityMode === 'size'
      ? Math.min(
          sizeCeiling(info, size, codec),
          Math.max(floorBitrate(size.width, size.height, info.fps), bitrateForSize(settings.targetMB * 1e6, seconds, audio.bitrate))
        )
      : Math.min(sourceCeiling(info, size, codec), bitrateFor(settings.quality, size.width, size.height, info.fps, codec))
  return {
    container: containerOf(settings.format),
    copy,
    videoCodec: codec,
    ...size,
    videoBitrate,
    audio: audio.mode,
    audioCodec: audio.codec,
    audioBitrate: audio.bitrate,
    audioReason: audio.reason,
    frameRate: 0,
    quality: settings.quality,
    trim: { start: trim.start, end: trim.end }
  }
}

/** A GIF or animated WebP: no sound, a few frames a second, the quality as it's set. */
function planAnimation(info: VideoInfo, settings: VideoSettings, trim: Trim): EncodePlan {
  const format = settings.format as AnimationFormat
  return {
    container: format,
    copy: false,
    videoCodec: format,
    ...outputSize(info, settings.animResolution),
    videoBitrate: 0,
    audio: 'drop',
    audioCodec: 'aac',
    audioBitrate: 0,
    audioReason: null,
    // Never more frames than the original has.
    frameRate: Math.min(settings.frameRate, Math.max(1, Math.round(info.fps || 30))),
    quality: settings.quality,
    trim: { start: trim.start, end: trim.end }
  }
}

/**
 * Only the sound, in an M4A: copied when it's AAC already and Original is chosen, made as AAC
 * otherwise, as Opus where the browser can't make AAC (Firefox), or nothing when there's no
 * sound to keep.
 */
function planSound(info: VideoInfo, settings: VideoSettings, trim: Trim, support?: Support | null): EncodePlan {
  const audio = info.audio
  const base = {
    container: 'm4a' as const,
    copy: false,
    videoCodec: 'none' as const,
    width: 0,
    height: 0,
    videoBitrate: 0,
    frameRate: 0,
    quality: settings.quality,
    trim: { start: trim.start, end: trim.end }
  }
  const bitrate = soundBitrate(settings.quality)
  const out = (mode: EncodePlan['audio'], codec: EncodePlan['audioCodec'], rate: number, reason: AudioReason): EncodePlan =>
    ({ ...base, copy: mode === 'copy', audio: mode, audioCodec: codec, audioBitrate: rate, audioReason: reason })
  if (!audio) return out('drop', 'aac', 0, null)
  if (settings.qualityMode === 'copy' && canCopySound(info)) return out('copy', 'aac', audio.bitrate ?? AUDIO_BITRATE, null)
  if (!audio.canDecode) return canCopySound(info) ? out('copy', 'aac', audio.bitrate ?? AUDIO_BITRATE, null) : out('drop', 'aac', 0, 'cant-decode')
  if (!support || support.audio.aac) return out('encode', 'aac', bitrate, null)
  if (support.audio.opus) return out('encode', 'opus', bitrate, 'opus-in-mp4')
  return canCopySound(info) ? out('copy', 'aac', audio.bitrate ?? AUDIO_BITRATE, null) : out('drop', 'aac', 0, 'cant-encode')
}

/** The sound can go into an M4A as it is. */
export function canCopySound(info: VideoInfo): boolean {
  return info.audio?.codec === 'aac'
}

/** How many frames an animation will have. */
export function animationFrames(plan: EncodePlan): number {
  return Math.max(1, Math.ceil((plan.trim.end - plan.trim.start) * plan.frameRate - 1e-6))
}

/**
 * Bytes per pixel of each frame of an animation, before any has been made: a first guess, for
 * camera footage. A frame made for the preview gives the real figure for the clip.
 */
export function animationDensity(plan: EncodePlan): number {
  const q = Math.max(1, Math.min(100, plan.quality)) / 100
  return plan.container === 'gif' ? 0.25 + 0.35 * (gifColors(plan.quality) / 256) : 0.03 + 0.3 * q ** 3
}

/** The formats this device can make at all. Before it's been asked, H.264 and VP9 are assumed. */
export function formatsAvailable(support: Pick<Support, 'video'> | null): VideoFormat[] {
  if (!support) return ['mp4', 'webm', 'gif', 'webp', 'm4a']
  return VIDEO_FORMATS.filter(f => (support.video[f]?.length ?? 0) > 0)
}

/** The video formats this device's encoders make; none means it can only copy, or make animations. */
export function encodersAvailable(support: Pick<Support, 'video'> | null): VideoFormat[] {
  return formatsAvailable(support).filter(f => !isExtra(f))
}

/**
 * The settings to change so the export is one this device can make: another format when it can't
 * make this one, and the biggest resolution it can manage when the chosen one is too big. Null
 * when nothing needs to change.
 */
export function fitToDevice(settings: VideoSettings, support: Support, info?: VideoInfo): Partial<VideoSettings> | null {
  const formats = formatsAvailable(support)
  if (!encodersAvailable(support).length && !isExtra(settings.format)) {
    // Nothing can be made, but the picture can still be copied into a container that takes it.
    const into = info && VIDEO_FORMATS.find(f => canCopyVideo(info, f))
    if (!into) return null
    const changes: Partial<VideoSettings> = {}
    if (settings.qualityMode !== 'copy') changes.qualityMode = 'copy'
    if (!canCopyVideo(info, settings.format)) changes.format = into
    return Object.keys(changes).length ? changes : null
  }
  const changes: Partial<VideoSettings> = {}
  const format = formats.includes(settings.format) ? settings.format : formats[0]!
  if (format !== settings.format) changes.format = format
  // Sound alone has no picture size to fit.
  if (!isSoundOnly(format)) {
    const wanted = wantedResolution({ ...settings, format })
    const resolution = largestFrom(wanted, support.video[format])
    if (resolution !== null && resolution !== wanted) Object.assign(changes, resolutionChange({ ...settings, format }, resolution))
  }
  return Object.keys(changes).length ? changes : null
}

/**
 * The resolution one clip is made at: the one chosen, or smaller when this device's encoder can't
 * take that size for this clip, or gave up on it (`cap`).
 */
export function resolutionFor(info: VideoInfo, settings: VideoSettings, support: Support | null, cap: Resolution | null): Resolution {
  const allowed = support?.video[settings.format]
  const wanted = wantedResolution(settings)
  let r = allowed?.length ? largestFrom(wanted, allowed) ?? wanted : wanted
  const area = (x: Resolution) => {
    const size = outputSize(info, x)
    return size.width * size.height
  }
  if (cap !== null && area(cap) < area(r)) r = cap
  return r
}

/** The first resolution at or below `wanted` that's in `allowed`, or the smallest allowed one. */
function largestFrom(wanted: Resolution, allowed: Resolution[]): Resolution | null {
  if (!allowed.length) return null
  const from = RESOLUTIONS.indexOf(wanted)
  return RESOLUTIONS.slice(from).find(r => allowed.includes(r)) ?? allowed.at(-1)!
}

/** A smaller resolution to try after the encoder gave up on this size; null when there's none. */
export function smallerResolution(info: VideoInfo, plan: EncodePlan, allowed: Resolution[]): Resolution | null {
  const area = plan.width * plan.height
  return RESOLUTIONS.find((r) => {
    const size = outputSize(info, r)
    return allowed.includes(r) && size.width * size.height < area
  }) ?? null
}

/** The file size to expect, in bytes; null when it can't be told before making it. */
export function estimateBytes(plan: EncodePlan, density?: number | null): number | null {
  if (plan.frameRate) return Math.round(plan.width * plan.height * animationFrames(plan) * (density ?? animationDensity(plan)))
  if (plan.copy && !plan.videoBitrate && plan.container !== 'm4a') return null
  const seconds = Math.max(0, plan.trim.end - plan.trim.start)
  return Math.round(((plan.videoBitrate + plan.audioBitrate) * seconds) / 8 * 1.01)
}

/** True when a file size target can't be met without the picture falling apart. */
export function targetTooSmall(info: VideoInfo, settings: VideoSettings, trim: Trim, support?: Support | null): boolean {
  if (settings.qualityMode !== 'size' || isExtra(settings.format)) return false
  const size = outputSize(info, settings.resolution)
  const audio = audioOut(info, settings, support)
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

export const VIDEO_EXTENSION: Record<VideoContainer, string> = { mp4: 'mp4', webm: 'webm', gif: 'gif', webp: 'webp', m4a: 'm4a' }
export const VIDEO_MIME: Record<VideoContainer, string> = { mp4: 'video/mp4', webm: 'video/webm', gif: 'image/gif', webp: 'image/webp', m4a: 'audio/mp4' }

export function videoFilename(name: string, container: VideoContainer): string {
  const base = name.replace(/\.[^/.]+$/, '') || 'video'
  return `${base}.${VIDEO_EXTENSION[container]}`
}

/** Making video needs the browser's own encoders and decoders (WebCodecs). */
export const hasWebCodecs = typeof window === 'undefined' || ('VideoEncoder' in window && 'VideoDecoder' in window)

const VIDEO_EXTENSIONS = /\.(mp4|m4v|mov|qt|webm|mkv)$/i

export function isVideoFile(file: File): boolean {
  return file.type.startsWith('video/') || VIDEO_EXTENSIONS.test(file.name)
}

export const VIDEO_ACCEPT = 'video/mp4,video/quicktime,video/webm,video/x-matroska,image/gif,.mp4,.m4v,.mov,.webm,.mkv,.gif'

/** A GIF: still ones go with the images, moving ones open here. */
export function isGifFile(file: File): boolean {
  return file.type === 'image/gif' || /\.gif$/i.test(file.name)
}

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
  if (VIDEO_FORMATS.includes(raw.format as VideoFormat)) s.format = raw.format as VideoFormat
  if (typeof raw.quality === 'number' && raw.quality >= 1 && raw.quality <= 100) s.quality = Math.round(raw.quality)
  if (raw.qualityMode === 'quality' || raw.qualityMode === 'size' || raw.qualityMode === 'copy') s.qualityMode = raw.qualityMode
  if (typeof raw.targetMB === 'number' && raw.targetMB > 0 && raw.targetMB <= 10_000) s.targetMB = raw.targetMB
  if (VIDEO_RESOLUTIONS.includes(raw.resolution as Resolution)) s.resolution = raw.resolution as Resolution
  if (typeof raw.sound === 'boolean') s.sound = raw.sound
  if (ANIMATION_RESOLUTIONS.includes(raw.animResolution as Resolution)) s.animResolution = raw.animResolution as Resolution
  if (FRAME_RATES.includes(raw.frameRate as number)) s.frameRate = raw.frameRate as number
  return s
}
