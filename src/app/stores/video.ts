import { defineStore } from 'pinia'
import { markRaw, reactive, toRaw } from 'vue'
import { t } from '@/i18n'
import { readJSON, writeSoon } from '@/app/persist'
import { downloadFile, uniqueName } from '@/utils/file'
import { VideoError, videoWorker } from '@/app/video/client'
import {
  canCopyVideo,
  encodersAvailable,
  isExtra,
  estimateBytes,
  fitToDevice,
  formatsAvailable,
  hasWebCodecs,
  normalizeVideoSettings,
  outputSize,
  planExport,
  resolutionFor,
  retryBitrate,
  smallerResolution,
  videoFilename,
  VIDEO_FORMATS,
  wantedResolution,
  withResolution,
  type EncodePlan,
  type Resolution,
  type Support,
  type Trim,
  type VideoFormat,
  type VideoInfo,
  type VideoSettings
} from '@/app/video/plan'
import { codecLabel } from '@/app/video/labels'
import { useToastStore } from './toast'

/*
 * The videos being worked on: a list of clips, one of them on screen. The settings are shared;
 * each clip has its own trim, its own place in the video, and its own export. Nothing is kept
 * between visits except the settings: videos are too big to hold on to.
 */

const SETTINGS_KEY = 'shifteo:video-settings'
const PREVIEW_DELAY_MS = 220
const STRIP_FRAMES = 16
/** Twice the height it is shown at, for sharp screens. */
const STRIP_HEIGHT = 80
/** The tray's thumbnails, at twice their shown height */
const THUMB_HEIGHT = 120

export type ExportStatus = 'idle' | 'running' | 'done' | 'error'
export type ClipJob = 'idle' | 'waiting' | 'running' | 'done' | 'error'

interface Preview {
  bitmap: ImageBitmap
  /** The clip and the look it was made with; see `lookKey`. */
  clip: string
  look: string
  time: number
}

/**
 * Bytes per pixel of an animation's frame, measured from a preview: by clip and look, and the last
 * one measured for each look, for clips without their own yet.
 */
type Densities = Record<string, number>

interface Made {
  file: File
  url: string
  size: number
  /** `planKey` of what it was made from, so a change shows it's out of date. */
  key: string
  droppedAudio: boolean
}

export interface Clip {
  id: string
  file: File
  /** Object URL of the original, for playing it */
  url: string | null
  info: VideoInfo | null
  /** What this device can make for this clip's size */
  support: Support | null
  status: 'opening' | 'ready' | 'error'
  /** Heading and text for the error screen, and whether another file could do better. */
  errorTitle: string
  errorKind: 'file' | 'browser' | 'device'
  error: string
  trim: Trim
  /** Where it's paused, in seconds */
  time: number
  /** Object URL of a small frame, for the tray */
  thumb: string | null
  /** Small frames across the video, for the timeline */
  strip: ImageBitmap[]
  /** The largest size the encoder managed, after it gave up on a bigger one */
  cap: Resolution | null
  job: ClipJob
  progress: number
  made: Made | null
  exportError: string
}

interface VideoState {
  clips: Clip[]
  selectedId: string | null
  /** What this device makes in general, before any clip has been asked about */
  device: Support | null
  settings: VideoSettings
  playing: boolean
  /** False when this browser can't play the clip itself, and frames come from the worker. */
  playable: boolean
  preview: Preview | null
  previewing: boolean
  /** The export of every clip that needs one, one after another */
  exportStatus: ExportStatus
  /** Of the whole run, 0–1 */
  progress: number
  /** Which clip of the run is being made, counting from 1 */
  run: { index: number; total: number }
  /** The second, smaller try at a file size target */
  retrying: boolean
  startedAt: number
  exportError: string
  densities: Densities
}

let previewTimer: ReturnType<typeof setTimeout> | null = null
let previewJob: number | null = null
let exportJob: { id: number; clip: string } | null = null
let cancelled = false
let wakeLock: { release(): Promise<void> } | null = null
let nextClip = 0
let measuring = false

/** Keep the screen on while exporting: a locked phone stops the page, and the export with it. */
async function holdScreen(on: boolean) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) {
      wakeLock = await (navigator as Navigator & { wakeLock: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock.request('screen')
    } else if (!on && wakeLock) {
      await wakeLock.release()
      wakeLock = null
    }
  } catch {
    // Not offered, or refused (low battery): the export still runs.
  }
}

/** The parts of a plan that change how a frame looks. */
function lookKey(plan: EncodePlan): string {
  if (plan.container === 'm4a') return 'sound'
  if (plan.frameRate) return `${plan.videoCodec}:${plan.width}x${plan.height}:q${plan.quality}`
  return plan.copy ? 'copy' : `${plan.videoCodec}:${plan.width}x${plan.height}:${plan.videoBitrate}`
}

/** What an animation's density depends on, apart from the picture. */
function densityKey(plan: EncodePlan): string {
  return `${plan.videoCodec}:q${plan.quality}`
}

/** A clip's file size to expect, with what its previews have measured for animations. */
function estimateFor(densities: Densities, clip: Clip, plan: EncodePlan): number | null {
  if (!plan.frameRate) return estimateBytes(plan)
  const key = densityKey(plan)
  return estimateBytes(plan, densities[`${clip.id}:${key}`] ?? densities[`*:${key}`] ?? null)
}

/** Why a video can't be read, naming its codec and what to do about it. */
function cantDecode(codec: string | null | undefined): string {
  if (codec === 'prores') return t('video.errors.prores')
  if (codec === 'hevc') return t('video.errors.hevc')
  if (codec === 'av1') return t('video.errors.av1')
  if (codec) return t('video.errors.cantDecodeCodec', { codec: codecLabel(codec) })
  return t('video.errors.cantDecode')
}

function messageFor(error: unknown, codec?: string | null): string {
  const code = error instanceof VideoError ? error.code : 'failed'
  if (code === 'unreadable') return t('video.errors.unreadable')
  if (code === 'no-video') return t('video.errors.noVideo')
  if (code === 'cant-decode') return cantDecode(codec)
  if (code === 'cant-encode') return t('video.errors.cantEncode')
  return t('video.errors.failed')
}

function isCancel(error: unknown): boolean {
  return error instanceof VideoError && error.code === 'cancelled'
}

/** The settings one clip is made with: the shared ones, at a size this device can make for it. */
function settingsFor(settings: VideoSettings, clip: Clip): VideoSettings {
  if (!clip.info) return settings
  return withResolution(settings, resolutionFor(clip.info, settings, clip.support, clip.cap))
}

function planFor(settings: VideoSettings, clip: Clip): EncodePlan | null {
  return clip.info && clip.status === 'ready' ? planExport(clip.info, settingsFor(settings, clip), clip.trim, clip.support) : null
}

function planKeyOf(plan: EncodePlan | null): string {
  return plan ? JSON.stringify(plan) : ''
}

/** Whether the clip has anything to make: a video with no sound has nothing for an M4A. */
function exportable(settings: VideoSettings, clip: Clip): boolean {
  const plan = planFor(settings, clip)
  return !!plan && !(plan.container === 'm4a' && plan.audio === 'drop')
}

/** The clip's export matches the settings on screen. */
function isCurrent(settings: VideoSettings, clip: Clip): boolean {
  return !!clip.made && clip.made.key === planKeyOf(planFor(settings, clip))
}

function seconds(clip: Clip): number {
  return Math.max(0.1, clip.trim.end - clip.trim.start)
}

/*
 * Undo and redo for the video page: the settings and a clip's trim. Kept apart from the images'
 * history, so each page undoes its own changes. Dragging a handle or a slider is one step.
 */
interface Snap {
  settings: VideoSettings
  clip: string | null
  trim: Trim | null
}
interface VideoStep {
  before: Snap
  after: Snap
  key: string
  at: number
}
const CONTINUOUS = new Set(['quality', 'targetMB', 'trim'])
const JOIN_MS = 700
const past: VideoStep[] = []
const future: VideoStep[] = []
export const videoHistory = reactive({ canUndo: false, canRedo: false })

function syncHistory() {
  videoHistory.canUndo = past.length > 0
  videoHistory.canRedo = future.length > 0
}

function stepKey(keys: string[]): string {
  return keys.length && keys.every(k => CONTINUOUS.has(k)) ? [...keys].sort().join(',') : `${keys.join(',')}:${Math.random()}`
}

function recordStep(before: Snap, after: Snap, key: string) {
  if (JSON.stringify(before) === JSON.stringify(after)) return
  const now = Date.now()
  const last = past.at(-1)
  if (last && last.key === key && now - last.at < JOIN_MS) {
    last.after = after
    last.at = now
  } else {
    past.push({ before, after, key, at: now })
    if (past.length > 100) past.shift()
  }
  future.length = 0
  syncHistory()
}

/** A frame as a small JPEG for the tray. */
async function thumbOf(frame: ImageBitmap): Promise<string> {
  const canvas = new OffscreenCanvas(frame.width, frame.height)
  canvas.getContext('2d')!.drawImage(frame, 0, 0)
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 })
  return URL.createObjectURL(blob)
}

export const useVideo = defineStore('video', {
  state: (): VideoState => ({
    clips: [],
    selectedId: null,
    device: null,
    settings: normalizeVideoSettings(readJSON<Record<string, unknown>>(SETTINGS_KEY)),
    playing: false,
    playable: true,
    preview: null,
    previewing: false,
    exportStatus: 'idle',
    progress: 0,
    run: { index: 0, total: 0 },
    retrying: false,
    startedAt: 0,
    exportError: '',
    densities: {}
  }),

  getters: {
    /** The clip on screen */
    clip(state): Clip | null {
      return state.clips.find(c => c.id === state.selectedId) ?? null
    },
    file(): File | null {
      return this.clip?.file ?? null
    },
    url(): string | null {
      return this.clip?.url ?? null
    },
    info(): VideoInfo | null {
      return this.clip?.status === 'ready' || this.clip?.status === 'error' ? this.clip.info : null
    },
    /** What this device can make: for the clip on screen, or in general before there is one. */
    support(state): Support | null {
      return this.clip?.support ?? state.device
    },
    status(): 'empty' | 'opening' | 'ready' | 'error' {
      return this.clip?.status ?? 'empty'
    },
    errorTitle(): string {
      return this.clip?.errorTitle ?? ''
    },
    errorKind(): Clip['errorKind'] {
      return this.clip?.errorKind ?? 'file'
    },
    error(): string {
      return this.clip?.error ?? ''
    },
    trim(): Trim {
      return this.clip?.trim ?? { start: 0, end: 0 }
    },
    time(): number {
      return this.clip?.time ?? 0
    },
    strip(): ImageBitmap[] {
      return this.clip?.strip ?? []
    },
    made(): Made | null {
      return this.clip?.made ?? null
    },
    plan(state): EncodePlan | null {
      return this.clip ? planFor(state.settings, this.clip) : null
    },
    planKey(): string {
      return planKeyOf(this.plan)
    },
    look(): string {
      return this.plan ? lookKey(this.plan) : ''
    },
    estimate(state): number | null {
      return this.clip && this.plan ? estimateFor(state.densities, this.clip, this.plan) : null
    },
    /** The clip on screen's export matches the settings on screen. */
    current(state): boolean {
      return !!this.clip && isCurrent(state.settings, this.clip)
    },
    /** The original can go into the chosen container as it is. */
    copyable(state): boolean {
      return !!this.info && canCopyVideo(this.info, state.settings.format)
    },
    /** Whether this device can make a format; copying the picture needs no encoder. */
    canMake(state) {
      const made = formatsAvailable(this.support)
      return (format: VideoFormat) => made.includes(format)
        || (state.settings.qualityMode === 'copy' && !!this.info && canCopyVideo(this.info, format))
    },
    /** The formats to offer: HEVC only where the device makes it. */
    formats(): VideoFormat[] {
      const made = formatsAvailable(this.support)
      return this.support ? VIDEO_FORMATS.filter(f => f !== 'hevc' || made.includes(f)) : ['mp4', 'webm', 'gif', 'webp']
    },
    /** The clip on screen is made smaller than the chosen size, and why. */
    capped(state): { from: Resolution; to: Resolution; failed: boolean } | null {
      const clip = this.clip
      if (!clip?.info || clip.status !== 'ready' || state.settings.qualityMode === 'copy') return null
      const wanted = wantedResolution(state.settings)
      const to = wantedResolution(settingsFor(state.settings, clip))
      if (to === wanted) return null
      const a = outputSize(clip.info, to)
      const b = outputSize(clip.info, wanted)
      if (a.width === b.width && a.height === b.height) return null
      return { from: wanted, to, failed: clip.cap === to }
    },
    trimmed(): boolean {
      return !!this.info && (this.trim.start > 0.05 || this.trim.end < this.info.duration - 0.05)
    },
    /** Clips that can be exported */
    ready(state): Clip[] {
      return state.clips.filter(c => c.status === 'ready')
    },
    /** Clips whose export is missing or out of date */
    pending(state): Clip[] {
      return state.clips.filter(c => c.status === 'ready' && exportable(state.settings, c) && !isCurrent(state.settings, c))
    },
    /** Clips with something to make from them in the format chosen */
    exportable(state): Clip[] {
      return state.clips.filter(c => c.status === 'ready' && exportable(state.settings, c))
    },
    /** Clips left out because they have no sound to keep on its own */
    silent(state): Clip[] {
      return state.clips.filter(c => c.status === 'ready' && !exportable(state.settings, c))
    },
    /** Clips whose export matches the settings */
    finished(state): Clip[] {
      return state.clips.filter(c => c.status === 'ready' && isCurrent(state.settings, c))
    },
    /** All the clips together, as they'll come out: made where made, estimated otherwise. */
    totals(state): { before: number; after: number | null; length: number } {
      let before = 0
      let after: number | null = 0
      let length = 0
      for (const clip of state.clips) {
        if (clip.status !== 'ready' || !exportable(state.settings, clip)) continue
        before += clip.file.size
        length += seconds(clip)
        const size = isCurrent(state.settings, clip) ? clip.made!.size : estimateFor(state.densities, clip, planFor(state.settings, clip)!)
        after = after === null || size === null ? null : after + size
      }
      return { before, after, length }
    },
    /** What the clips still to export will weigh together; null when one can't be told. */
    pendingEstimate(state): number | null {
      let sum = 0
      for (const clip of this.pending) {
        const size = estimateFor(state.densities, clip, planFor(state.settings, clip)!)
        if (size === null) return null
        sum += size
      }
      return sum
    },
    /** One clip's estimate or result, for the tray. */
    sizeOf(state) {
      return (clip: Clip): { size: number | null; made: boolean } => {
        if (isCurrent(state.settings, clip)) return { size: clip.made!.size, made: true }
        const plan = planFor(state.settings, clip)
        return { size: plan ? estimateFor(state.densities, clip, plan) : null, made: false }
      }
    }
  },

  actions: {
    /** Before any video: find out which formats this device makes, to show the right ones. */
    async probeDevice() {
      if (!hasWebCodecs || this.device) return
      try {
        this.device = await videoWorker.support()
        this.fitFormat(this.device)
      } catch (error) {
        console.warn('[Shifteo] Couldn’t ask the encoders', error)
      }
    },

    /**
     * Move the shared format onto one this device makes, and to copying when it can't encode at
     * all. Not a step to undo, and not saved: another device may make the one chosen.
     */
    fitFormat(support: Support, info?: VideoInfo) {
      const changes = fitToDevice(this.settings, support, info)
      if (changes?.format) this.settings.format = changes.format
      if (changes?.qualityMode) this.settings.qualityMode = changes.qualityMode
    },

    /** Open one video on its own, as the sample does. */
    async open(file: File) {
      await this.addFiles([file])
    },

    /** Add videos to the list; the first new one goes on screen. Opened one after another. */
    async addFiles(files: File[]) {
      const added: Clip[] = files.map(file => ({
        id: `clip-${++nextClip}`,
        file: markRaw(file),
        url: null,
        info: null,
        support: null,
        status: 'opening',
        errorTitle: '',
        errorKind: 'file',
        error: '',
        trim: { start: 0, end: 0 },
        time: 0,
        thumb: null,
        strip: [],
        cap: null,
        job: 'idle',
        progress: 0,
        made: null,
        exportError: ''
      }))
      if (!added.length) return
      this.clips.push(...added)
      this.select(added[0]!.id)
      for (const clip of added) await this.openClip(clip.id)
    },

    /** The clip in the store, by id: the reactive one, not a copy. */
    find(id: string): Clip | undefined {
      return this.clips.find(c => c.id === id)
    },

    fail(clip: Clip, title: string, message: string, kind: Clip['errorKind'] = 'file') {
      clip.status = 'error'
      clip.errorKind = kind
      clip.errorTitle = title
      clip.error = message
    },

    async openClip(id: string) {
      const clip = this.find(id)
      if (!clip) return
      if (!hasWebCodecs) {
        this.fail(clip, t('video.errors.browserTitle'), t('video.errors.browser'), 'browser')
        return
      }
      try {
        const { info, proxy } = await videoWorker.open(id, clip.file)
        const support = await videoWorker.support(id)
        const live = this.find(id)
        if (!live) return
        live.info = info
        live.support = support
        live.trim = { start: 0, end: info.duration }
        live.time = Math.min(info.duration / 3, 3)
        // A GIF plays from the video made of it when it opened.
        live.url = URL.createObjectURL(proxy ?? live.file)
        // A format this browser can't decode still opens, to say so plainly.
        if (!info.canDecode) {
          this.fail(live, t('video.errors.openFailed'), cantDecode(info.codec))
          return
        }
        if (!formatsAvailable(support).length && !canCopyVideo(info, 'mp4') && !canCopyVideo(info, 'webm')) {
          this.fail(live, t('video.errors.deviceTitle'), t('video.errors.device'), 'device')
          return
        }
        live.status = 'ready'
        this.fitFormat(support, info)
        if (this.settings.qualityMode === 'copy' && !canCopyVideo(info, this.settings.format) && encodersAvailable(support).length) {
          this.settings.qualityMode = 'quality'
        }
        if (!encodersAvailable(support).length) useToastStore().error(t('video.errors.copyOnlyTitle'), t('video.errors.copyOnly'))
        void this.loadThumb(id)
        if (this.selectedId === id) {
          this.playable = true
          this.schedulePreview(0)
          void this.loadStrip(id)
        }
      } catch (error) {
        const live = this.find(id)
        if (live) this.fail(live, t('video.errors.openFailed'), messageFor(error))
      }
    },

    async loadThumb(id: string) {
      try {
        const [frame] = await videoWorker.strip(id, 1, THUMB_HEIGHT)
        if (!frame) return
        const url = await thumbOf(frame)
        frame.close()
        const clip = this.find(id)
        if (clip) clip.thumb = url
        else URL.revokeObjectURL(url)
      } catch (error) {
        console.warn('[Shifteo] No thumbnail', error)
      }
    },

    async loadStrip(id: string) {
      const clip = this.find(id)
      if (!clip || clip.strip.length || clip.status !== 'ready') return
      try {
        const frames = await videoWorker.strip(id, STRIP_FRAMES, STRIP_HEIGHT)
        const live = this.find(id)
        if (!live) {
          for (const frame of frames) frame.close()
          return
        }
        live.strip = frames.map(f => markRaw(f))
      } catch (error) {
        console.warn('[Shifteo] No filmstrip', error)
      }
    },

    /** Put a clip on screen. */
    select(id: string) {
      if (this.selectedId === id) return
      if (previewTimer) clearTimeout(previewTimer)
      if (previewJob !== null) void videoWorker.cancel(previewJob)
      previewJob = null
      this.selectedId = id
      this.playing = false
      this.playable = true
      this.previewing = false
      const clip = this.find(id)
      if (clip?.status === 'ready') {
        void this.loadStrip(id)
        this.schedulePreview(0)
      }
    },

    /** Step to the next or previous clip. */
    selectOffset(delta: number) {
      if (this.clips.length < 2) return
      const index = this.clips.findIndex(c => c.id === this.selectedId)
      const next = (index + delta + this.clips.length) % this.clips.length
      this.select(this.clips[next]!.id)
    },

    /** Take a clip off the list, and let go of everything it held. */
    remove(id: string) {
      const index = this.clips.findIndex(c => c.id === id)
      const clip = this.clips[index]
      if (!clip) return
      if (exportJob?.clip === id) void videoWorker.cancel(exportJob.id)
      if (this.preview?.clip === id) {
        this.preview.bitmap.close()
        this.preview = null
      }
      if (clip.url) URL.revokeObjectURL(clip.url)
      if (clip.thumb) URL.revokeObjectURL(clip.thumb)
      if (clip.made) URL.revokeObjectURL(clip.made.url)
      for (const frame of clip.strip) frame.close()
      this.clips.splice(index, 1)
      void videoWorker.close(id)
      if (this.selectedId === id) {
        const next = this.clips[Math.min(index, this.clips.length - 1)]
        this.selectedId = null
        if (next) this.select(next.id)
        else this.reset()
      }
    },

    /** Take every clip off the list. */
    close() {
      for (const clip of [...this.clips]) this.remove(clip.id)
      this.reset()
    },

    reset() {
      if (previewTimer) clearTimeout(previewTimer)
      if (exportJob) void videoWorker.cancel(exportJob.id)
      exportJob = null
      previewJob = null
      void holdScreen(false)
      this.preview?.bitmap.close()
      Object.assign(this, {
        selectedId: null,
        playing: false,
        playable: true,
        preview: null,
        previewing: false,
        exportStatus: 'idle',
        progress: 0,
        retrying: false,
        exportError: ''
      })
      past.length = 0
      future.length = 0
      syncHistory()
    },

    snap(): Snap {
      return { settings: structuredClone(toRaw(this.settings)), clip: this.selectedId, trim: this.clip ? { ...this.clip.trim } : null }
    },

    updateSettings(changes: Partial<VideoSettings>) {
      const before = this.snap()
      Object.assign(this.settings, changes)
      recordStep(before, this.snap(), stepKey(Object.keys(changes)))
      this.applySettings()
    },

    applySettings() {
      writeSoon(SETTINGS_KEY, () => this.settings)
      if (this.exportStatus === 'done' || this.exportStatus === 'error') this.exportStatus = 'idle'
      this.schedulePreview()
    },

    setTrim(start: number, end: number) {
      const clip = this.clip
      if (!clip?.info) return
      const before = this.snap()
      const d = clip.info.duration
      const s = Math.max(0, Math.min(start, d))
      const e = Math.max(s + Math.min(0.5, d), Math.min(end, d))
      clip.trim = { start: s, end: Math.min(d, e) }
      recordStep(before, this.snap(), `trim:${clip.id}`)
    },

    applySnap(snap: Snap) {
      Object.assign(this.settings, structuredClone(snap.settings))
      const clip = snap.clip ? this.find(snap.clip) : undefined
      if (clip && snap.trim) {
        clip.trim = { ...snap.trim }
        if (this.selectedId !== clip.id) this.select(clip.id)
      }
      this.applySettings()
    },

    undo(): boolean {
      const step = past.pop()
      if (!step) return false
      future.push(step)
      syncHistory()
      this.applySnap(step.before)
      return true
    },

    redo(): boolean {
      const step = future.pop()
      if (!step) return false
      past.push(step)
      syncHistory()
      this.applySnap(step.after)
      return true
    },

    seek(time: number) {
      const clip = this.clip
      if (!clip?.info) return
      clip.time = Math.max(0, Math.min(time, clip.info.duration))
    },

    /** Choose a format, if this device can make it. */
    pickFormat(format: VideoFormat) {
      if (this.canMake(format)) this.updateSettings({ format })
    },

    /** Make the paused frame again, once changes stop for a moment. */
    schedulePreview(delay = PREVIEW_DELAY_MS) {
      if (previewTimer) clearTimeout(previewTimer)
      const clip = this.clip
      if (!clip || !this.plan || this.playing || clip.status !== 'ready' || this.exportStatus === 'running') return
      // Copying changes no picture, and sound alone has none.
      if (this.plan.copy || this.plan.container === 'm4a') return
      const preview = this.preview
      if (preview && preview.clip === clip.id && preview.look === this.look && Math.abs(preview.time - clip.time) < 0.02) return
      previewTimer = setTimeout(() => void this.makePreview(), delay)
    },

    async makePreview() {
      const clip = this.clip
      const plan = this.plan
      if (!clip || !plan || plan.copy || plan.container === 'm4a') return
      const look = this.look
      const time = clip.time
      if (previewJob !== null) void videoWorker.cancel(previewJob)
      const job = videoWorker.preview(clip.id, time, plan)
      previewJob = job.id
      this.previewing = true
      try {
        const result = await job.done
        if (previewJob !== job.id) {
          result.frame.close()
          return
        }
        this.preview?.bitmap.close()
        this.preview = { bitmap: markRaw(result.frame), clip: clip.id, look, time: result.time }
        if (plan.frameRate && result.bytes) {
          this.recordDensity(clip.id, plan, result.bytes)
          void this.measureOthers()
        }
      } catch (error) {
        if (isCancel(error)) return
        console.warn('[Shifteo] Preview failed', error)
        // The encoder refusing this size shows up here first: make this clip smaller from now on.
        if (error instanceof VideoError && error.code === 'cant-encode' && previewJob === job.id) this.capAfterFailure(clip.id, plan)
      } finally {
        if (previewJob === job.id) {
          previewJob = null
          this.previewing = false
        }
      }
    },

    recordDensity(id: string, plan: EncodePlan, bytes: number) {
      const density = bytes / (plan.width * plan.height)
      const key = densityKey(plan)
      this.densities[`${id}:${key}`] = density
      this.densities[`*:${key}`] = density
    },

    /**
     * An animation weighs what its pictures make it weigh: one frame of each other clip is made too,
     * quietly, so every clip's size is from its own pictures and not a guess.
     */
    async measureOthers() {
      if (measuring) return
      measuring = true
      try {
        for (const clip of this.ready) {
          const plan = planFor(this.settings, clip)
          if (!plan?.frameRate || this.exportStatus === 'running') break
          if (this.densities[`${clip.id}:${densityKey(plan)}`] !== undefined) continue
          const result = await videoWorker.preview(clip.id, clip.time, plan).done.catch(() => null)
          result?.frame.close()
          if (result?.bytes && this.find(clip.id)) this.recordDensity(clip.id, plan, result.bytes)
        }
      } finally {
        measuring = false
      }
    },

    /**
     * Hardware encoders can refuse a size they said they'd take. Make this clip at the next size
     * down from now on; false when there's no smaller one.
     */
    capAfterFailure(id: string, plan: EncodePlan): boolean {
      const clip = this.find(id)
      // Animations are made here, frame by frame, with no encoder to give up.
      if (!clip?.info || plan.frameRate || plan.container === 'm4a') return false
      const smaller = smallerResolution(clip.info, plan, clip.support?.video[this.settings.format] ?? [])
      if (!smaller) return false
      clip.cap = smaller
      this.schedulePreview()
      return true
    },

    /** Export one clip, or every clip whose export is missing or out of date. */
    async exportVideo(only?: string) {
      if (this.exportStatus === 'running') return
      const targets = only ? this.pending.filter(c => c.id === only) : this.pending
      if (!targets.length) return
      if (previewJob !== null) void videoWorker.cancel(previewJob)
      if (previewTimer) clearTimeout(previewTimer)
      cancelled = false
      wasHidden = false
      this.exportStatus = 'running'
      this.exportError = ''
      this.progress = 0
      this.startedAt = performance.now()
      void holdScreen(true)
      for (const clip of targets) {
        clip.job = 'waiting'
        clip.progress = 0
        clip.exportError = ''
      }
      const total = targets.reduce((sum, c) => sum + seconds(c), 0)
      this.run = { index: 0, total: targets.length }
      let done = 0
      const failures: Clip[] = []
      let droppedAudio = false
      try {
        for (const target of targets) {
          const clip = this.find(target.id)
          if (cancelled) break
          if (!clip) continue
          clip.job = 'running'
          this.run = { index: this.run.index + 1, total: targets.length }
          const share = seconds(clip) / total
          const onProgress = (p: number) => {
            clip.progress = p
            this.progress = Math.min(1, done + p * share)
          }
          try {
            const made = await this.exportClip(clip, onProgress)
            const live = this.find(clip.id)
            if (!live) continue
            if (live.made) URL.revokeObjectURL(live.made.url)
            live.made = made
            live.job = 'done'
            droppedAudio ||= made.droppedAudio
          } catch (error) {
            const live = this.find(clip.id)
            if (isCancel(error)) {
              if (live) live.job = 'idle'
              if (cancelled) break
              continue
            }
            if (!live) continue
            live.job = 'error'
            live.exportError = document.visibilityState === 'hidden' || wasHidden ? t('video.errors.background') : messageFor(error, live.info?.codec)
            failures.push(live)
          } finally {
            done += share
            this.progress = Math.min(1, done)
          }
        }
      } finally {
        for (const clip of this.clips) if (clip.job === 'waiting' || clip.job === 'running') clip.job = 'idle'
        exportJob = null
        this.retrying = false
        void holdScreen(false)
        wasHidden = false
      }
      if (cancelled) {
        this.exportStatus = 'idle'
      } else if (failures.length) {
        this.exportStatus = 'error'
        this.exportError = failures[0]!.exportError
        const title = targets.length > 1 ? t('video.errors.someFailed', { n: failures.length, total: targets.length }) : t('video.errors.exportFailed')
        useToastStore().error(title, this.exportError)
      } else {
        this.exportStatus = 'done'
      }
      if (droppedAudio) useToastStore().error(t('video.noSound'), t('video.noSoundHint'))
      this.schedulePreview()
    },

    /**
     * Make one clip's file. A size target too big after the first go is made once more, smaller;
     * an encoder that gives up at this size is tried once at the next size down.
     */
    async exportClip(clip: Clip, onProgress: (p: number) => void): Promise<Made> {
      const name = videoFilename(clip.file.name, planFor(this.settings, clip)!.container)
      for (let attempt = 0; ; attempt++) {
        const plan = planFor(this.settings, clip)!
        const key = planKeyOf(plan)
        try {
          this.retrying = false
          let result = await this.runExport(clip.id, plan, name, onProgress)
          const target = this.settings.targetMB * 1e6
          if (this.settings.qualityMode === 'size' && !plan.copy && !isExtra(this.settings.format) && result.file.size > target && !cancelled) {
            this.retrying = true
            onProgress(0)
            result = await this.runExport(clip.id, { ...plan, videoBitrate: retryBitrate(plan, result.file.size, target) }, name, onProgress)
          }
          return { file: markRaw(result.file), url: URL.createObjectURL(result.file), size: result.file.size, key, droppedAudio: result.droppedAudio }
        } catch (error) {
          const code = error instanceof VideoError ? error.code : 'failed'
          const encoderGaveUp = (code === 'cant-encode' || code === 'failed') && !plan.copy && !cancelled && document.visibilityState !== 'hidden'
          if (attempt === 0 && encoderGaveUp && this.capAfterFailure(clip.id, plan)) continue
          throw error
        }
      }
    },

    async runExport(clip: string, plan: EncodePlan, name: string, onProgress: (p: number) => void) {
      const job = videoWorker.export(clip, plan, name, onProgress)
      exportJob = { id: job.id, clip }
      return job.done
    },

    cancelExport() {
      cancelled = true
      if (exportJob) void videoWorker.cancel(exportJob.id)
    },

    /** Save one clip's export, the one on screen by default. */
    async download(id?: string) {
      const clip = this.find(id ?? this.selectedId ?? '')
      if (!clip?.made) return
      await downloadFile(clip.made.file, clip.made.file.name)
    },

    /**
     * Save every finished export: one on its own, several as a ZIP. The ZIP is streamed into the
     * browser's private storage, so a batch of big videos never has to fit in memory.
     */
    async downloadAll() {
      const files = this.finished.map(c => c.made!.file)
      if (files.length < 2) {
        if (files[0]) await downloadFile(files[0], files[0].name)
        return
      }
      const { downloadZip } = await import('client-zip')
      const used = new Set<string>()
      const response = downloadZip(files.map(file => ({ name: uniqueName(file.name, used), input: file, lastModified: new Date() })))
      await downloadFile(await zipFile(response), t('video.save.zipName'))
    }
  }
})

let lastZip: string | null = null

/** The ZIP as a file on disk in the private storage, or in memory where there's none. */
async function zipFile(response: Response): Promise<Blob> {
  try {
    const root = await navigator.storage.getDirectory()
    if (lastZip) await root.removeEntry(lastZip).catch(() => undefined)
    // Named like the exports, so a tab closed before it's cleared has it cleared on a later visit.
    lastZip = `shifteo-export-${Date.now()}-videos.zip`
    const handle = await root.getFileHandle(lastZip, { create: true })
    const writable = await (handle as FileSystemFileHandle & { createWritable(): Promise<WritableStream> }).createWritable()
    await response.body!.pipeTo(writable)
    return await handle.getFile()
  } catch (error) {
    console.warn('[Shifteo] Building the ZIP in memory', error)
    return response.blob()
  }
}

/* An export that fails after the page was hidden most likely stopped because of it. */
let wasHidden = false
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && exportJob !== null) wasHidden = true
  })
}
