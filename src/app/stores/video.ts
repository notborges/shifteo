import { defineStore } from 'pinia'
import { markRaw } from 'vue'
import { t } from '@/i18n'
import { readJSON, writeSoon } from '@/app/persist'
import { downloadFile } from '@/utils/file'
import { VideoError, videoWorker } from '@/app/video/client'
import {
  canCopyVideo,
  estimateBytes,
  normalizeVideoSettings,
  planExport,
  retryBitrate,
  videoFilename,
  type EncodePlan,
  type Trim,
  type VideoInfo,
  type VideoSettings
} from '@/app/video/plan'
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
  error: string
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

function messageFor(error: unknown): string {
  const code = error instanceof VideoError ? error.code : 'failed'
  if (code === 'unreadable') return t('video.errors.unreadable')
  if (code === 'no-video') return t('video.errors.noVideo')
  if (code === 'cant-decode') return t('video.errors.cantDecode')
  if (code === 'cant-encode') return t('video.errors.cantEncode')
  return t('video.errors.failed')
}

export const useVideo = defineStore('video', {
  state: (): VideoState => ({
    file: null,
    url: null,
    info: null,
    status: 'empty',
    error: '',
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
      return state.info ? planExport(state.info, state.settings, state.trim) : null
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
    trimmed(state): boolean {
      return !!state.info && (state.trim.start > 0.05 || state.trim.end < state.info.duration - 0.05)
    }
  },

  actions: {
    async open(file: File) {
      this.close()
      this.file = markRaw(file)
      this.status = 'opening'
      try {
        const info = await videoWorker.open(file)
        if (this.file !== file) return
        this.info = info
        this.trim = { start: 0, end: info.duration }
        this.time = Math.min(info.duration / 3, 3)
        this.url = URL.createObjectURL(file)
        this.playable = true
        this.status = 'ready'
        // A format this browser can't decode still opens, to say so plainly.
        if (!info.canDecode) {
          this.status = 'error'
          this.error = t('video.errors.cantDecode')
          return
        }
        if (this.settings.qualityMode === 'copy' && !this.copyable) this.settings.qualityMode = 'quality'
        this.schedulePreview(0)
        void this.loadStrip(file)
      } catch (error) {
        if (this.file !== file) return
        this.status = 'error'
        this.error = messageFor(error)
      }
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
        error: '',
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

    updateSettings(changes: Partial<VideoSettings>) {
      Object.assign(this.settings, changes)
      writeSoon(SETTINGS_KEY, () => this.settings)
      this.schedulePreview()
    },

    setTrim(start: number, end: number) {
      const d = this.info?.duration ?? 0
      const s = Math.max(0, Math.min(start, d))
      const e = Math.max(s + Math.min(0.5, d), Math.min(end, d))
      this.trim = { start: s, end: Math.min(d, e) }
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
        if (!(error instanceof VideoError && error.code === 'cancelled')) console.warn('[Shifteo] Preview failed', error)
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
        this.exportError = document.visibilityState === 'hidden' || wasHidden ? t('video.errors.background') : messageFor(error)
        useToastStore().error(t('video.errors.exportFailed'), this.exportError)
      } finally {
        exportJob = null
        this.retrying = false
        void holdScreen(false)
        wasHidden = false
        this.schedulePreview()
      }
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
