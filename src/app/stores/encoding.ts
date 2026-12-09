import { markRaw } from 'vue'
import { ConvertCancelled, imageWorkerPool } from '@/workers/workerPool'
import { MAX_SIZE_Q, findQuality } from '@/workers/sizeSearch'
import type { ImageFormat } from '@/constants/image'
import type { ImageConvertOpts } from '@/workers/types'
import type { ItemResult, OutputSettings, WorkItem } from '@/app/types'
import { buildConvertOpts, lookKey, optsKey, outputFilename } from '@/app/output'
import { canDisplay, decodeToPng, knownDisplayable } from '@/app/sources'
import type { useWorkspace } from './workspace'
import { t } from '@/i18n'

/*
 * The encode queue. Nothing is encoded while a setting is still moving: the image on screen
 * gets a quick draft once the change pauses, and full-quality encodes, and the other images,
 * once it has stopped. The live canvas shows the change in between, so waiting costs nothing
 * you can see. The image on screen always goes first.
 */

type Workspace = ReturnType<typeof useWorkspace>

const DRAFT_MS = 200
const SETTLE_MS = 600
/**
 * One job per worker. More would only wait in the pool's queue, where the image on screen
 * could no longer be moved ahead of them.
 */
const MAX_RUNNING = imageWorkerPool.size
/** Formats whose draft is meaningfully faster than the real encode. */
const DRAFTABLE = new Set<ImageFormat>(['webp', 'jpeg', 'avif', 'jxl', 'png'])
/** Results stay on screen while the next one fades in; their URLs are released after that. */
const RELEASE_DELAY_MS = 1000

let lastChange = 0
let running = 0
let draftTimer: ReturnType<typeof setTimeout> | null = null
let settleTimer: ReturnType<typeof setTimeout> | null = null
/** The settings key each image is being encoded for right now. */
const inflight = new Map<string, string>()
/** The quality the last size search found, by image: the next search starts there. */
const sizeHint = new Map<string, number>()

export function currentKey(item: WorkItem, settings: OutputSettings): string {
  return optsKey(buildConvertOpts(item, settings))
}

export function isCurrent(item: WorkItem, settings: OutputSettings): boolean {
  return item.result !== null && !item.result.draft && item.result.key === currentKey(item, settings)
}

/** Let go of a result. Its URLs live a moment longer: the old picture is still fading out. */
export function releaseResult(r: ItemResult | null) {
  if (!r) return
  const urls = [r.url, r.displayUrl].filter(Boolean)
  setTimeout(() => {
    for (const url of new Set(urls)) URL.revokeObjectURL(url)
    r.frame?.close()
  }, RELEASE_DELAY_MS)
}

/** Forget what the queue learned about an image that has been removed. */
export function forgetItem(id: string) {
  held.delete(id)
  sizeHint.delete(id)
}

/** A setting or edit changed: drop work for old settings and start again once changes stop. */
export function noteChange(ws: Workspace) {
  lastChange = Date.now()
  for (const item of ws.items) {
    if (item.status === 'done' && !isCurrent(item, ws.settings)) item.status = 'waiting'
    const key = inflight.get(item.id)
    if (key && key !== currentKey(item, ws.settings)) imageWorkerPool.cancel(item.id)
  }
  // The timers fire just after each threshold, so `nextJob` sees the change as past it.
  if (draftTimer) clearTimeout(draftTimer)
  draftTimer = setTimeout(() => pump(ws), DRAFT_MS + 10)
  if (settleTimer) clearTimeout(settleTimer)
  settleTimer = setTimeout(() => pump(ws), SETTLE_MS + 10)
}

/** Start as many jobs as there are free workers. */
export function pump(ws: Workspace) {
  imageWorkerPool.focus = ws.selected?.id ?? null
  while (running < MAX_RUNNING) {
    const job = nextJob(ws)
    if (!job) return
    if (job.strip) void previewInStrips(ws, job.item, job.opts, job.key)
    else void convertWhole(ws, job.item, job.opts, job.key, job.draft)
  }
}

interface NextJob {
  item: WorkItem
  opts: ImageConvertOpts
  key: string
  draft: boolean
  strip?: boolean
}

function nextJob(ws: Workspace): NextJob | null {
  const selected = ws.selected
  const since = Date.now() - lastChange
  const moving = since < DRAFT_MS
  const settling = since < SETTLE_MS
  const order = selected ? [selected, ...ws.items.filter(i => i !== selected)] : ws.items
  for (const item of order) {
    if (!item.sourceFile || !item.width || inflight.has(item.id)) continue
    if (item.errorKey === 'open') continue
    const opts = buildConvertOpts(item, ws.settings)
    const key = optsKey(opts)
    if (item.result?.key === key && !item.result.draft) {
      item.status = 'done'
      continue
    }
    if (item.status === 'error' && item.errorKey === key) continue
    if (moving) continue
    // The image on screen gets a quick draft first, so the change shows at once.
    if (item === selected && DRAFTABLE.has(opts.to) && item.result?.key !== key) {
      const strip = canStrip && STRIPPED.has(opts.to) && !stripFailed.has(key)
      return { item, opts, key, draft: true, strip }
    }
    if (settling) continue
    return { item, opts, key, draft: false }
  }
  return null
}

/** Mark an image as being worked on for `key` while `work` runs, then look for the next job. */
async function track(ws: Workspace, item: WorkItem, key: string, work: () => Promise<void>) {
  running++
  inflight.set(item.id, key)
  item.status = 'working'
  item.progress = 0
  try {
    await work()
  } finally {
    if (item.status === 'working' && currentKey(item, ws.settings) !== key) item.status = 'waiting'
    running--
    inflight.delete(item.id)
    item.progress = 0
    pump(ws)
  }
}

function setResult(item: WorkItem, result: ItemResult) {
  const previous = item.result
  item.result = markRaw(result)
  releaseResult(previous)
}

/* Whole files */

function convertWhole(ws: Workspace, item: WorkItem, opts: ImageConvertOpts, key: string, draft: boolean) {
  item.error = null
  return track(ws, item, key, async () => {
    try {
      // Until it's known, assume the browser can't show JPEG XL or TIFF (Chrome and Firefox can't).
      const display = !(knownDisplayable(`out:${opts.to}`) ?? !(opts.to === 'jxl' || opts.to === 'tiff'))
      const qualityHint = !draft && opts.targetBytes ? sizeHint.get(item.id) : undefined
      const res = await imageWorkerPool.convert(item.sourceFile!, { ...opts, draft, display, qualityHint }, {
        itemId: item.id,
        onProgress: (p) => { if (inflight.get(item.id) === key) item.progress = p }
      })
      if (!ws.items.includes(item)) return
      if (!res.blob || res.blob.size === 0) throw new Error('The encoder returned an empty file')

      const format = res.format as ImageFormat
      const url = URL.createObjectURL(res.blob)
      let displayUrl = url
      if (res.displayBlob) {
        displayUrl = URL.createObjectURL(res.displayBlob)
        if (knownDisplayable(`out:${format}`) === undefined) void canDisplay(res.blob, `out:${format}`)
      } else if (!(await canDisplay(res.blob, `out:${format}`))) {
        displayUrl = URL.createObjectURL(await decodeToPng(res.blob, outputFilename(item.name, format)))
      }
      if (!ws.items.includes(item)) {
        for (const u of new Set([url, displayUrl])) URL.revokeObjectURL(u)
        return
      }

      setResult(item, {
        blob: markRaw(res.blob),
        url,
        displayUrl,
        size: res.blob.size,
        width: res.width,
        height: res.height,
        format,
        key,
        look: lookKey(opts),
        draft,
        quality: res.quality !== undefined ? Math.round(res.quality * 100) : null,
        hasAlpha: res.hasAlpha
      })
      item.status = currentKey(item, ws.settings) !== key ? 'waiting' : draft ? 'working' : 'done'
      item.errorKey = null
    } catch (error) {
      if (error instanceof ConvertCancelled) {
        if (item.status === 'working') item.status = 'waiting'
        return
      }
      console.error('[Shifteo] Conversion failed for', item.name, error)
      if (!ws.items.includes(item)) return
      item.status = 'error'
      item.errorKey = key
      const message = error instanceof Error ? error.message.replace(/^Image conversion failed: /, '') : ''
      item.error = message ? t('errors.convertWith', { message }) : t('errors.convert')
    }
  })
}

/*
 * Strip previews. The picture on screen is cut into bands that every worker encodes at once
 * with the real settings, so the preview shows the true quality several times sooner than one
 * encoder could make the whole file. The single file follows a moment later.
 */

const STRIPPED = new Set<ImageFormat>(['webp', 'jpeg', 'avif', 'jxl'])
const STRIP_MIME: Partial<Record<ImageFormat, string>> = { webp: 'image/webp', jpeg: 'image/jpeg', avif: 'image/avif' }
const canStrip = typeof SharedArrayBuffer !== 'undefined' && typeof crossOriginIsolated !== 'undefined' &&
  crossOriginIsolated && typeof OffscreenCanvas !== 'undefined'
/** Pixels per band, so the work splits evenly without bands too small to compress well. */
const BAND_PIXELS = 350_000
/** Probes the size search may spend on a preview before settling. */
const PREVIEW_PROBES = 6

interface Held { look: string; pixels: SharedArrayBuffer; width: number; height: number; hasAlpha: boolean }
/** Finished pixels for the last two looks on screen, by image. */
const held = new Map<string, Held>()
/** Settings a strip preview failed for; those get a whole draft instead. */
const stripFailed = new Set<string>()

function hold(id: string, value: Held) {
  held.delete(id)
  held.set(id, value)
  while (held.size > 2) held.delete(held.keys().next().value!)
}

/** Bands of about `BAND_PIXELS` each, one per worker at most, on 64-row boundaries. */
function bands(width: number, height: number): { y: number; rows: number }[] {
  const n = Math.max(1, Math.min(imageWorkerPool.size, Math.round((width * height) / BAND_PIXELS)))
  const step = Math.max(64, Math.ceil(height / n / 64) * 64)
  const out: { y: number; rows: number }[] = []
  for (let y = 0; y < height; y += step) out.push({ y, rows: Math.min(step, height - y) })
  return out
}

function previewInStrips(ws: Workspace, item: WorkItem, opts: ImageConvertOpts, key: string) {
  const stale = () => !ws.items.includes(item) || currentKey(item, ws.settings) !== key
  return track(ws, item, key, async () => {
    try {
      const look = lookKey(opts)
      let px = held.get(item.id)
      if (px?.look !== look) {
        const res = await imageWorkerPool.convert(item.sourceFile!, { ...opts, pixels: true }, { itemId: item.id, urgent: true })
        if (!res.pixels) throw new Error('The worker returned no pixels')
        px = { look, pixels: res.pixels, width: res.width, height: res.height, hasAlpha: res.hasAlpha }
        hold(item.id, px)
      }
      if (stale()) return
      const pic = px
      const parts = bands(pic.width, pic.height)
      const encodeAt = (quality?: number) => Promise.all(parts.map(b => imageWorkerPool.strip(item.id, {
        pixels: pic.pixels, width: pic.width, y: b.y, rows: b.rows, to: opts.to, quality, lossless: opts.lossless
      })))
      const total = (buffers: ArrayBuffer[]) => buffers.reduce((sum, b) => sum + b.byteLength, 0)

      let quality = opts.quality
      let buffers: ArrayBuffer[]
      if (opts.targetBytes && !opts.lossless) {
        const kept = new Map<number, ArrayBuffer[]>()
        const found = await findQuality(async (q) => {
          if (stale()) throw new ConvertCancelled()
          const encoded = await encodeAt(q / 100)
          kept.set(q, encoded)
          return total(encoded)
        }, opts.targetBytes, PREVIEW_PROBES, new Map(), [sizeHint.get(item.id) ?? 60], MAX_SIZE_Q)
        sizeHint.set(item.id, found)
        quality = found / 100
        buffers = kept.get(found) ?? await encodeAt(quality)
      } else {
        buffers = await encodeAt(quality)
      }
      if (stale()) return

      const mime = STRIP_MIME[opts.to]
      const bitmaps = await Promise.all(buffers.map(b => mime
        ? createImageBitmap(new Blob([b], { type: mime }))
        : imageWorkerPool.show(item.id, b)))
      const canvas = new OffscreenCanvas(pic.width, pic.height)
      const ctx = canvas.getContext('2d')!
      bitmaps.forEach((bitmap, i) => {
        ctx.drawImage(bitmap, 0, parts[i]!.y)
        bitmap.close()
      })
      const frame = canvas.transferToImageBitmap()
      if (stale() || (item.result?.key === key && !item.result.draft)) {
        frame.close()
        return
      }
      setResult(item, {
        blob: markRaw(new Blob()),
        url: '',
        displayUrl: '',
        frame: markRaw(frame),
        size: total(buffers),
        width: pic.width,
        height: pic.height,
        format: opts.to,
        key,
        look,
        draft: true,
        quality: quality !== undefined && !opts.lossless ? Math.round(quality * 100) : null,
        hasAlpha: pic.hasAlpha
      })
    } catch (error) {
      if (!(error instanceof ConvertCancelled)) {
        console.warn('[Shifteo] Strip preview failed; using a whole draft', error)
        stripFailed.add(key)
      }
    }
  })
}
