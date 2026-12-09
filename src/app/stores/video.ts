import { defineStore } from 'pinia'
import { markRaw, reactive, toRaw } from 'vue'
import { t } from '@/i18n'
import { readJSON, writeSoon } from '@/app/persist'
import { downloadFile } from '@/utils/file'
import { VideoError, videoWorker } from '@/app/video/client'
import {
  canCopyVideo,
  estimateBytes,
  fitToDevice,
  formatsAvailable,
  hasWebCodecs,
  normalizeVideoSettings,
  planExport,
  retryBitrate,
  smallerResolution,
  videoFilename,
  type EncodePlan,
  type Resolution,
  type Support,
  type Trim,
  type VideoFormat,
  type VideoInfo,
  type VideoSettings
} from '@/app/video/plan'
import { codecLabel, formatLabel } from '@/app/video/labels'
import { useToastStore } from './toast'

/*
 * The video being worked on: one file at a time, its settings, where it is paused, the preview
 * of the paused frame, and the export. Nothing is kept between visits except the settings: a
 * video is too big to hold on to.
 */

const SETTINGS_KEY = 'shifteo:video-settings'
const PREVIEW_DELAY_MS = 220
const STRIP_FRAMES = 16
/** Twice the height it is shown at, for sharp screens. */
const STRIP_HEIGHT = 80

export type ExportStatus = 'idle' | 'running' | 'done' | 'error'

interface Preview {
  bitmap: ImageBitmap
  /** The look it was made with; see `lookKey`. */
  look: string
  time: number
}

interface Made {
  file: File
  url: string
  size: number
  /** `planKey` of what it was made from, so a change shows it's out of date. */
  key: string
  droppedAudio: boolean
}

interface VideoState {
  file: File | null
  /** Object URL of the original, for playing it */
  url: string | null
  info: VideoInfo | null
  status: 'empty' | 'opening' | 'ready' | 'error'
  /** Heading and text for the error screen, and whether another file could do better. */
  errorTitle: string
  errorKind: 'file' | 'browser' | 'device'
  error: string
  /** What this device can make: per resolution once a video is open, roughly before that. */
  support: Support | null
  /** The resolution was lowered on opening, because the device can't make the one chosen. */
  capped: { from: Resolution } | null
  /** After the encoder gave up at a size: a smaller one it can make. */
  fallback: Resolution | null
  settings: VideoSettings
  trim: Trim
  /** Where the original is, in seconds */
  time: number
  playing: boolean
  /** False when this browser can't play the file itself, and frames come from the worker. */
  playable: boolean
  preview: Preview | null
  previewing: boolean
  /** Small frames across the video, for the timeline */
  strip: ImageBitmap[]
  exportStatus: ExportStatus
  progress: number
  /** The second, smaller try at a file size target */
  retrying: boolean
  startedAt: number
  made: Made | null
  exportError: string
}

let previewTimer: ReturnType<typeof setTimeout> | null = null
let previewJob: number | null = null
let exportJob: number | null = null
let wakeLock: { release(): Promise<void> } | null = null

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
  return plan.copy ? 'copy' : `${plan.videoCodec}:${plan.width}x${plan.height}:${plan.videoBitrate}`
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

/*
 * Undo and redo for the video page: the settings and the trim. Kept apart from the images' history,
 * so each page undoes its own changes. Dragging a handle or a slider is one step.
 */
interface Snap {
  settings: VideoSettings
  trim: Trim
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

function clearVideoHistory() {
  past.length = 0
  future.length = 0
  syncHistory()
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

export const useVideo = defineStore('video', {
  state: (): VideoState => ({
    file: null,
    url: null,
    info: null,
    status: 'empty',
    errorTitle: '',
    errorKind: 'file',
    error: '',
    support: null,
    capped: null,
    fallback: null,
    settings: normalizeVideoSettings(readJSON<Record<string, unknown>>(SETTINGS_KEY)),
    trim: { start: 0, end: 0 },
    time: 0,
    playing: false,
    playable: true,
    preview: null,
    previewing: false,
    strip: [],
    exportStatus: 'idle',
    progress: 0,
    retrying: false,
    startedAt: 0,
    made: null,
    exportError: ''
  }),

  getters: {
    plan(state): EncodePlan | null {
      return state.info ? planExport(state.info, state.settings, state.trim, state.support) : null
    },
    /** The formats to offer: HEVC only where the device makes it. */
    formats(state): VideoFormat[] {
      const made = formatsAvailable(state.support)
      // Formats it can't make stay on show, greyed out, so it's clear they exist.
      return state.support ? (['mp4', 'hevc', 'webm'] as VideoFormat[]).filter(f => f !== 'hevc' || made.includes(f)) : ['mp4', 'webm']
    },
    planKey(): string {
      return this.plan ? JSON.stringify(this.plan) : ''
    },
    look(): string {
      return this.plan ? lookKey(this.plan) : ''
    },
    estimate(): number | null {
      return this.plan ? estimateBytes(this.plan) : null
    },
    /** The made file is from the settings on screen. */
    current(): boolean {
      return !!this.made && this.made.key === this.planKey
    },
    /** The original can go into the chosen container as it is. */
    copyable(state): boolean {
      return !!state.info && canCopyVideo(state.info, state.settings.format)
    },
    /** Whether this device can make a format; copying the picture needs no encoder. */
    canMake(state) {
      const made = formatsAvailable(state.support)
      return (format: VideoFormat) => made.includes(format)
        || (state.settings.qualityMode === 'copy' && !!state.info && canCopyVideo(state.info, format))
    },
    trimmed(state): boolean {
      return !!state.info && (state.trim.start > 0.05 || state.trim.end < state.info.duration - 0.05)
    }
  },

  actions: {
    /** Before any video: find out which formats this device makes, to show the right ones. */
    async probeDevice() {
      if (!hasWebCodecs || this.support || this.file) return
      try {
        const support = await videoWorker.support()
        if (!this.file) this.support = support
      } catch (error) {
        console.warn('[Shifteo] Couldn’t ask the encoders', error)
      }
    },

    /** Choose a format, if this device can make it. */
    pickFormat(format: VideoFormat) {
      if (this.canMake(format)) this.updateSettings({ format })
    },

    fail(title: string, message: string, kind: VideoState['errorKind'] = 'file') {
      this.status = 'error'
      this.errorKind = kind
      this.errorTitle = title
      this.error = message
    },

    async open(file: File) {
      this.close()
      this.file = markRaw(file)
      this.status = 'opening'
      clearVideoHistory()
      if (!hasWebCodecs) {
        this.fail(t('video.errors.browserTitle'), t('video.errors.browser'), 'browser')
        return
      }
      try {
        const info = await videoWorker.open(file)
        if (this.file !== file) return
        const support = await videoWorker.support()
        if (this.file !== file) return
        this.info = info
        this.support = support
        this.trim = { start: 0, end: info.duration }
        this.time = Math.min(info.duration / 3, 3)
        this.url = URL.createObjectURL(file)
        this.playable = true
        this.status = 'ready'
        // A format this browser can't decode still opens, to say so plainly.
        if (!info.canDecode) {
          this.fail(t('video.errors.openFailed'), cantDecode(info.codec))
          return
        }
        if (!formatsAvailable(support).length && !canCopyVideo(info, 'mp4') && !canCopyVideo(info, 'webm')) {
          this.fail(t('video.errors.deviceTitle'), t('video.errors.device'), 'device')
          return
        }
        if (this.settings.qualityMode === 'copy' && !this.copyable) this.settings.qualityMode = 'quality'
        this.fitSettings()
        if (!formatsAvailable(support).length) useToastStore().error(t('video.errors.copyOnlyTitle'), t('video.errors.copyOnly'))
        this.schedulePreview(0)
        void this.loadStrip(file)
      } catch (error) {
        if (this.file !== file) return
        this.fail(t('video.errors.openFailed'), messageFor(error))
      }
    },

    /**
     * Move the settings onto a format and resolution this device can make. Not a step to undo, and
     * not saved: another video, or another device, may make the ones chosen.
     */
    fitSettings() {
      if (!this.support || !this.info) return
      const before = this.settings.resolution
      const changes = fitToDevice(this.settings, this.support, this.info)
      if (!changes) return
      Object.assign(this.settings, changes)
      if (changes.resolution) this.capped = { from: before }
    },

    close() {
      if (previewTimer) clearTimeout(previewTimer)
      if (exportJob !== null) void videoWorker.cancel(exportJob)
      exportJob = null
      previewJob = null
      void holdScreen(false)
      if (this.url) URL.revokeObjectURL(this.url)
      this.dropMade()
      this.preview?.bitmap.close()
      for (const frame of this.strip) frame.close()
      Object.assign(this, {
        strip: [],
        file: null,
        url: null,
        info: null,
        status: 'empty',
        errorTitle: '',
        errorKind: 'file',
        error: '',
        capped: null,
        fallback: null,
        time: 0,
        playing: false,
        preview: null,
        previewing: false,
        exportStatus: 'idle',
        progress: 0,
        retrying: false,
        exportError: ''
      })
      void videoWorker.close()
    },

    async loadStrip(file: File) {
      try {
        const frames = await videoWorker.strip(STRIP_FRAMES, STRIP_HEIGHT)
        if (this.file !== file) {
          for (const frame of frames) frame.close()
          return
        }
        this.strip = frames.map(f => markRaw(f))
      } catch (error) {
        console.warn('[Shifteo] No filmstrip', error)
      }
    },

    dropMade() {
      if (this.made) URL.revokeObjectURL(this.made.url)
      this.made = null
      if (this.exportStatus === 'done') this.exportStatus = 'idle'
    },

    snap(): Snap {
      return { settings: structuredClone(toRaw(this.settings)), trim: { ...this.trim } }
    },

    updateSettings(changes: Partial<VideoSettings>) {
      const before = this.snap()
      // The size asked for before it was lowered: a new format may make it.
      const wanted = changes.format && !changes.resolution ? this.capped?.from : undefined
      Object.assign(this.settings, changes)
      if (changes.format && !changes.resolution) {
        if (wanted !== undefined) this.settings.resolution = wanted
        this.capped = null
        this.fitSettings()
      } else if (changes.resolution) {
        this.capped = null
      }
      recordStep(before, this.snap(), stepKey(Object.keys(changes)))
      this.applySettings()
    },

    applySettings() {
      this.fallback = null
      writeSoon(SETTINGS_KEY, () => this.settings)
      this.schedulePreview()
    },

    setTrim(start: number, end: number) {
      const before = this.snap()
      const d = this.info?.duration ?? 0
      const s = Math.max(0, Math.min(start, d))
      const e = Math.max(s + Math.min(0.5, d), Math.min(end, d))
      this.trim = { start: s, end: Math.min(d, e) }
      recordStep(before, this.snap(), 'trim')
    },

    applySnap(snap: Snap) {
      Object.assign(this.settings, structuredClone(snap.settings))
      if (this.info) this.trim = { ...snap.trim }
      this.capped = null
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
      const d = this.info?.duration ?? 0
      this.time = Math.max(0, Math.min(time, d))
    },

    /** Make the paused frame again, once changes stop for a moment. */
    schedulePreview(delay = PREVIEW_DELAY_MS) {
      if (previewTimer) clearTimeout(previewTimer)
      if (!this.plan || this.playing || this.status !== 'ready' || this.exportStatus === 'running') return
      if (this.plan.copy) return
      if (this.preview && this.preview.look === this.look && Math.abs(this.preview.time - this.time) < 0.02) return
      previewTimer = setTimeout(() => void this.makePreview(), delay)
    },

    async makePreview() {
      const plan = this.plan
      if (!plan || plan.copy) return
      const look = this.look
      const time = this.time
      if (previewJob !== null) void videoWorker.cancel(previewJob)
      const job = videoWorker.preview(time, plan)
      previewJob = job.id
      this.previewing = true
      try {
        const result = await job.done
        if (previewJob !== job.id) {
          result.frame.close()
          return
        }
        this.preview?.bitmap.close()
        this.preview = { bitmap: markRaw(result.frame), look, time: result.time }
      } catch (error) {
        if (error instanceof VideoError && error.code === 'cancelled') return
        console.warn('[Shifteo] Preview failed', error)
        // The encoder refusing this size shows up here first: offer the smaller one before exporting.
        if (error instanceof VideoError && error.code === 'cant-encode' && previewJob === job.id) this.encodeFailure(error, plan)
      } finally {
        if (previewJob === job.id) {
          previewJob = null
          this.previewing = false
        }
      }
    },

    async exportVideo() {
      const plan = this.plan
      const file = this.file
      if (!plan || !file || this.exportStatus === 'running') return
      if (previewJob !== null) void videoWorker.cancel(previewJob)
      if (previewTimer) clearTimeout(previewTimer)
      const key = this.planKey
      const name = videoFilename(file.name, plan.container)
      this.dropMade()
      this.fallback = null
      this.exportStatus = 'running'
      this.progress = 0
      this.retrying = false
      this.exportError = ''
      this.startedAt = performance.now()
      void holdScreen(true)
      try {
        let result = await this.runExport(plan, name)
        const target = this.settings.targetMB * 1e6
        // Encoders overshoot; one more go, smaller by as much as it ran over.
        if (this.settings.qualityMode === 'size' && !plan.copy && result.file.size > target && this.file === file) {
          this.retrying = true
          this.progress = 0
          this.startedAt = performance.now()
          result = await this.runExport({ ...plan, videoBitrate: retryBitrate(plan, result.file.size, target) }, name)
        }
        if (this.file !== file) return
        this.made = { file: markRaw(result.file), url: URL.createObjectURL(result.file), size: result.file.size, key, droppedAudio: result.droppedAudio }
        this.exportStatus = 'done'
        if (result.droppedAudio) useToastStore().error(t('video.noSound'), t('video.noSoundHint'))
      } catch (error) {
        if (error instanceof VideoError && error.code === 'cancelled') {
          this.exportStatus = 'idle'
          return
        }
        this.exportStatus = 'error'
        if (document.visibilityState === 'hidden' || wasHidden) {
          this.exportError = t('video.errors.background')
        } else {
          this.exportError = this.encodeFailure(error, plan)
        }
        useToastStore().error(t('video.errors.exportFailed'), this.exportError)
      } finally {
        exportJob = null
        this.retrying = false
        void holdScreen(false)
        wasHidden = false
        this.schedulePreview()
      }
    },

    /**
     * What to say when the encoder gave up. Hardware encoders can refuse a size they said they'd
     * take, so a smaller one it can make is offered when there is one.
     */
    encodeFailure(error: unknown, plan: EncodePlan): string {
      const code = error instanceof VideoError ? error.code : 'failed'
      const info = this.info
      if (code === 'cant-decode' || plan.copy || !info || (code !== 'cant-encode' && code !== 'failed')) return messageFor(error, info?.codec)
      const format = formatLabel(this.settings.format)
      const size = `${Math.min(plan.width, plan.height)}p`
      this.fallback = smallerResolution(info, plan, this.support?.video[this.settings.format] ?? [])
      if (this.fallback) return t('video.errors.cantEncodeSize', { format, size })
      const other = formatsAvailable(this.support).find(f => f !== this.settings.format)
      return other ? t('video.errors.cantEncodeTry', { format, other: formatLabel(other) }) : t('video.errors.cantEncode')
    },

    /** Export again at the smaller size offered after a failure. */
    async exportAt(resolution: Resolution) {
      this.updateSettings({ resolution })
      await this.exportVideo()
    },

    async runExport(plan: EncodePlan, name: string) {
      const job = videoWorker.export(plan, name, (p) => { this.progress = p })
      exportJob = job.id
      return job.done
    },

    cancelExport() {
      if (exportJob !== null) void videoWorker.cancel(exportJob)
    },

    async download() {
      if (!this.made) return
      await downloadFile(this.made.file, this.made.file.name)
    }
  }
})

/* An export that fails after the page was hidden most likely stopped because of it. */
let wasHidden = false
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && exportJob !== null) wasHidden = true
  })
}
