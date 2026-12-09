import { defineStore } from 'pinia'
import { markRaw } from 'vue'
import { imageWorkerPool } from '@/workers/workerPool'
import { inferOriginalImageFormat, isFormatSupported } from '@/utils/format'
import { downloadAsZip, downloadFile, generateFileId } from '@/utils/file'
import { clearAllTempFiles, removeQueueJob, restoreQueueJobs, storeQueueJob } from '@/utils/idb'
import type { ImageEdits, OutputSettings, WorkItem } from '@/app/types'
import { buildConvertOpts, defaultEdits, normalizeSettings, outputFilename } from '@/app/output'
import { normalizeEffect } from '@/app/effects'
import { forgetBitmap } from '@/app/render'
import { readJSON, writeJSON, writeSoon } from '@/app/persist'
import { canDisplay, decodeToPng, rasterizeSvg, thumbnailFrom } from '@/app/sources'
import { currentKey, forgetItem, isCurrent, noteChange, pump, releaseResult } from './encoding'
import { useToastStore } from './toast'
import { changeKey, clearHistory, record, snapshot, takeRedo, takeUndo, type Step } from './history'
import { t } from '@/i18n'

const SETTINGS_KEY = 'shifteo:settings'
const EDITS_KEY = 'shifteo:edits'
/** Thumbnail width in CSS pixels; drawn at twice that for sharp screens. */
const THUMB_SIZE = 112

/** Encoders already loaded in the workers. */
const warmed = new Set<string>()

function revokeItem(item: WorkItem) {
  for (const url of [item.thumbUrl, item.previewUrl]) if (url) URL.revokeObjectURL(url)
  forgetBitmap(item.previewUrl)
  releaseResult(item.result)
  forgetItem(item.id)
}

/** `name`, or `name-2`, `name-3`… so every file in a zip keeps its own name. */
function uniqueName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name)
    return name
  }
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ''
  let n = 2
  while (used.has(`${base}-${n}${ext}`)) n++
  const next = `${base}-${n}${ext}`
  used.add(next)
  return next
}

interface WorkspaceState {
  items: WorkItem[]
  selectedId: string | null
  settings: OutputSettings
  restored: boolean
  zipping: boolean
}

export const useWorkspace = defineStore('workspace', {
  state: (): WorkspaceState => ({
    items: [],
    selectedId: null,
    settings: normalizeSettings(readJSON<Record<string, unknown>>(SETTINGS_KEY)),
    restored: false,
    zipping: false
  }),

  getters: {
    selected(state): WorkItem | null {
      return state.items.find(i => i.id === state.selectedId) ?? state.items[0] ?? null
    },
    totals(state) {
      let before = 0
      let after = 0
      let done = 0
      for (const item of state.items) {
        if (item.result) {
          before += item.size
          after += item.result.size
          done++
        }
      }
      const pending = state.items.filter(i => i.status === 'waiting' || i.status === 'working').length
      const failed = state.items.filter(i => i.status === 'error').length
      return { before, after, done, pending, failed, count: state.items.length }
    }
  },

  actions: {
    currentKey(item: WorkItem): string {
      return currentKey(item, this.settings)
    },

    isCurrent(item: WorkItem): boolean {
      return isCurrent(item, this.settings)
    },

    /** Load the encoder for `format` in every worker, once, so its first file isn't slow. */
    warmFormat(format: string) {
      if (format === 'original' || warmed.has(format)) return
      warmed.add(format)
      imageWorkerPool.warm(format)
    },

    /** Get the encoders for the formats in use loaded before the first file needs them. */
    warm() {
      for (const item of this.items) this.warmFormat(buildConvertOpts(item, this.settings).to)
      this.warmFormat(this.settings.format)
    },

    async addFiles(files: File[], ids?: string[]) {
      const toast = useToastStore()
      const accepted: WorkItem[] = []
      const rejected: string[] = []
      const savedEdits = readJSON<Record<string, ImageEdits>>(EDITS_KEY)

      files.forEach((file, index) => {
        if (!isFormatSupported(file)) {
          rejected.push(file.name || t('errors.pastedFile'))
          return
        }
        const id = ids?.[index] ?? generateFileId()
        const saved = savedEdits?.[id]
        // Pasted screenshots all arrive as "image.png"; give each its own name.
        const name = file.name && file.name !== 'image.png' ? file.name : `pasted-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`
        accepted.push({
          id,
          file: markRaw(file),
          name,
          size: file.size,
          sourceFormat: inferOriginalImageFormat(file),
          width: null,
          height: null,
          thumbUrl: null,
          previewUrl: null,
          edits: { ...defaultEdits(), ...saved, effect: normalizeEffect(saved?.effect) },
          status: 'waiting',
          progress: 0,
          error: null,
          errorKey: null,
          result: null,
          sourceFile: null
        })
      })

      if (rejected.length) {
        toast.error(
          t('errors.cantOpen', { n: rejected.length }),
          rejected.length === 1 ? t('errors.notAnImage', { name: rejected[0]! }) : rejected.slice(0, 3).join(', ')
        )
      }
      if (!accepted.length) return

      this.items.push(...accepted)
      if (!this.selectedId) this.selectedId = accepted[0]!.id

      await Promise.all(accepted.map(item => this.prepare(item.id, !ids)))
    },

    /** Decode an added file once for its size, preview and thumbnail, then queue it. */
    async prepare(id: string, persist: boolean) {
      const item = this.items.find(i => i.id === id)
      if (!item) return
      const file = item.file
      const gone = () => !this.items.includes(item)

      try {
        const source = item.sourceFormat === 'svg' ? await rasterizeSvg(file) : file
        // The browser draws most formats itself; the rest go through a worker to a PNG for the screen.
        const shown = await canDisplay(source, `in:${item.sourceFormat ?? file.type}`)
          ? source
          : await decodeToPng(source, item.name)
        const bitmap = await createImageBitmap(shown)
        try {
          item.width = bitmap.width
          item.height = bitmap.height
          item.previewUrl = URL.createObjectURL(shown)
          item.sourceFile = markRaw(source)
          if (gone()) {
            revokeItem(item)
            return
          }
          // Converting starts as soon as the size is known; the thumbnail follows.
          this.warm()
          this.pump()
          const thumb = await thumbnailFrom(bitmap, THUMB_SIZE)
          if (gone()) URL.revokeObjectURL(thumb)
          else item.thumbUrl = thumb
        } finally {
          bitmap.close()
        }
        if (persist && !gone()) {
          void storeQueueJob({ id: item.id, file, originalDimensions: { width: item.width, height: item.height } })
        }
      } catch (error) {
        console.error('[Shifteo] Could not open', item.name, error)
        item.status = 'error'
        item.error = t('errors.damaged')
        item.errorKey = 'open'
      }
    },

    /** Bring back the images from the last visit, with their edits. */
    async restore() {
      if (this.restored) return
      this.restored = true
      const saved = await restoreQueueJobs()
      if (!saved.length) return
      saved.sort((a, b) => a.id.localeCompare(b.id))
      for (const record of saved) if (record.thumbnailUrl) URL.revokeObjectURL(record.thumbnailUrl)
      await this.addFiles(saved.map(s => s.file), saved.map(s => s.id))
    },

    select(id: string) {
      this.selectedId = id
      this.pump()
    },

    selectOffset(delta: number) {
      if (!this.items.length) return
      const index = this.items.findIndex(i => i.id === this.selected?.id)
      const next = (index + delta + this.items.length) % this.items.length
      this.selectedId = this.items[next]!.id
    },

    updateSettings(changes: Partial<OutputSettings>) {
      const before = snapshot(this.settings)
      Object.assign(this.settings, changes)
      record({ items: [], settings: { before, after: snapshot(this.settings) }, key: changeKey('settings', Object.keys(changes)) })
      this.applySettings(changes)
    },

    /** Save the settings and convert again; shared by changes and by undo. */
    applySettings(changes: Partial<OutputSettings>) {
      writeSoon(SETTINGS_KEY, () => this.settings)
      if (changes.format) this.warm()
      this.schedule()
    },

    updateEdits(id: string, changes: Partial<ImageEdits>) {
      const item = this.items.find(i => i.id === id)
      if (!item) return
      const before = snapshot(item.edits)
      Object.assign(item.edits, changes)
      record({ items: [{ id, before, after: snapshot(item.edits) }], settings: null, key: changeKey(`edits:${id}`, Object.keys(changes)) })
      this.persistEdits()
      this.schedule()
    },

    resetEdits(id: string) {
      const item = this.items.find(i => i.id === id)
      if (!item) return
      const before = snapshot(item.edits)
      item.edits = defaultEdits()
      record({ items: [{ id, before, after: snapshot(item.edits) }], settings: null, key: `reset:${id}:${Date.now()}` })
      this.persistEdits()
      this.schedule()
    },

    /** Put back the edits and settings from before a step (undo), or after it (redo). */
    applyStep(step: Step, side: 'before' | 'after') {
      for (const change of step.items) {
        const item = this.items.find(i => i.id === change.id)
        if (item) item.edits = snapshot(change[side])
      }
      if (step.items.length) this.persistEdits()
      if (step.settings) {
        const next = snapshot(step.settings[side])
        const changed = Object.fromEntries(Object.entries(next).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(this.settings[k as keyof OutputSettings])))
        Object.assign(this.settings, next)
        this.applySettings(changed as Partial<OutputSettings>)
      } else {
        this.schedule()
      }
      // Show the image the step was about.
      const shown = step.items.find(c => this.items.some(i => i.id === c.id))
      if (shown && step.items.length === 1) this.selectedId = shown.id
    },

    /** Steps about images that are gone are skipped. Returns whether anything changed. */
    undo(): boolean {
      for (let step = takeUndo(); step; step = takeUndo()) {
        if (this.touches(step)) {
          this.applyStep(step, 'before')
          return true
        }
      }
      return false
    },

    redo(): boolean {
      for (let step = takeRedo(); step; step = takeRedo()) {
        if (this.touches(step)) {
          this.applyStep(step, 'after')
          return true
        }
      }
      return false
    },

    touches(step: Step): boolean {
      return !!step.settings || step.items.some(c => this.items.some(i => i.id === c.id))
    },

    copyEditsToAll(id: string) {
      const source = this.items.find(i => i.id === id)
      if (!source) return
      this.editAll(item => {
        if (item.id !== id) item.edits = snapshot(source.edits)
      })
    },

    /** Change every image's edits as one step, so one undo puts them all back. */
    updateEditsForAll(changes: Partial<ImageEdits>) {
      this.editAll(item => Object.assign(item.edits, snapshot(changes)))
    },

    editAll(change: (item: WorkItem) => void) {
      const steps = this.items.map(item => {
        const before = snapshot(item.edits)
        change(item)
        return { id: item.id, before, after: snapshot(item.edits) }
      })
      record({ items: steps, settings: null, key: `all:${Date.now()}` })
      this.persistEdits()
      this.schedule()
    },

    persistEdits() {
      writeSoon(EDITS_KEY, () => {
        const map: Record<string, ImageEdits> = {}
        for (const item of this.items) map[item.id] = item.edits
        return map
      })
    },

    async remove(id: string) {
      const index = this.items.findIndex(i => i.id === id)
      if (index === -1) return
      const [item] = this.items.splice(index, 1)
      if (item) revokeItem(item)
      if (this.selectedId === id) {
        this.selectedId = this.items[Math.min(index, this.items.length - 1)]?.id ?? null
      }
      this.persistEdits()
      await removeQueueJob(id).catch(() => undefined)
    },

    async clear() {
      clearHistory()
      for (const item of this.items) revokeItem(item)
      this.items = []
      this.selectedId = null
      writeJSON(EDITS_KEY, {})
      await clearAllTempFiles()
    },

    retry(id: string) {
      const item = this.items.find(i => i.id === id)
      if (!item) return
      const reopen = item.errorKey === 'open'
      item.status = 'waiting'
      item.error = null
      item.errorKey = null
      if (reopen) void this.prepare(id, false)
      else this.pump()
    },

    /** A setting or edit changed; see `noteChange`. */
    schedule() {
      noteChange(this)
    },

    pump() {
      pump(this)
    },

    /** Put the result on the clipboard. Clipboards take PNG everywhere, so it is copied as PNG. */
    async copyResult(id: string): Promise<boolean> {
      const item = this.items.find(i => i.id === id)
      const r = item?.result
      if (!r || r.draft) return false
      const png = (async () => {
        if (r.blob.type === 'image/png') return r.blob
        const source = await fetch(r.displayUrl).then(res => res.blob())
        const bitmap = await createImageBitmap(source)
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
        canvas.getContext('2d')!.drawImage(bitmap, 0, 0)
        bitmap.close()
        return canvas.convertToBlob({ type: 'image/png' })
      })()
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
        return true
      } catch (error) {
        console.error('[Shifteo] Could not copy', error)
        return false
      }
    },

    /** Finished results as files, named as they'd be saved. Built without waiting, so a tap can share them. */
    readyFiles(ids?: string[]): File[] {
      const used = new Set<string>()
      return this.items
        .filter(i => i.result && !i.result.draft && this.isCurrent(i) && (!ids || ids.includes(i.id)))
        .map(i => new File([i.result!.blob], uniqueName(outputFilename(i.name, i.result!.format), used), { type: i.result!.blob.type }))
    },

    async downloadOne(id: string) {
      const item = this.items.find(i => i.id === id)
      if (!item?.result || item.result.draft) return
      await downloadFile(item.result.blob, outputFilename(item.name, item.result.format))
    },

    async downloadAll() {
      const ready = this.items.filter(i => i.result && this.isCurrent(i))
      if (!ready.length) return
      if (ready.length === 1) {
        await this.downloadOne(ready[0]!.id)
        return
      }
      this.zipping = true
      try {
        const used = new Set<string>()
        const files = ready.map(item => ({
          blob: item.result!.blob,
          filename: uniqueName(outputFilename(item.name, item.result!.format), used)
        }))
        const stamp = new Date().toISOString().slice(0, 10)
        await downloadAsZip(files, `shifteo-${stamp}.zip`)
      } finally {
        this.zipping = false
      }
    }
  }
})
