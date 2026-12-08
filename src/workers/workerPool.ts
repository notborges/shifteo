import type { ImageConvertOpts, ImageConvertResult, ShowJob, StripJob } from './types'
import { toRaw } from 'vue'

export class ConvertCancelled extends Error {
  constructor() {
    super('Conversion cancelled')
    this.name = 'ConvertCancelled'
  }
}

interface Job {
  id: number
  /** The image the job is for, so it can be cancelled with it; null for a one-off decode. */
  owner: string | null
  /** A conversion of the owner: the worker keeps that image's steps for the next change. */
  holds: boolean
  /** A conversion reads its file; strip and show jobs carry their data ready to send. */
  file?: File
  opts?: ImageConvertOpts
  message?: { type: 'strip' | 'show'; data: StripJob | ShowJob; transfer: Transferable[] }
  resolve: (result: unknown) => void
  reject: (error: Error) => void
  onProgress?: (progress: number) => void
}

interface Slot {
  worker: Worker
  job: Job | null
  /** The image whose decoded steps this worker is holding. */
  itemId: string | null
}

/** Encoders that run for seconds; a stale job on one of these is worth killing the worker for. */
const SLOW = new Set(['avif', 'jxl'])

class ImageWorkerPool {
  private slots: Slot[] = []
  private queue: Job[] = []
  private nextId = 0
  /** The image on screen; its worker keeps it as long as possible. */
  focus: string | null = null
  /** One worker per core, keeping two for the page, up to eight. */
  readonly size = Math.max(2, Math.min((typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4) - 2, 8))

  private spawn(): Worker {
    const worker = new Worker(new URL('./image.worker.ts', import.meta.url), { type: 'module' })
    worker.addEventListener('message', (event: MessageEvent) => this.onMessage(worker, event))
    worker.addEventListener('error', (event: ErrorEvent) => {
      this.finish(worker, new Error(`Worker error: ${event.message || 'unknown'}`))
    })
    worker.addEventListener('messageerror', () => this.finish(worker, new Error('Worker message error')))
    return worker
  }

  private ensureSlots() {
    while (this.slots.length < this.size) this.slots.push({ worker: this.spawn(), job: null, itemId: null })
  }

  private slotOf(worker: Worker) {
    return this.slots.find(s => s.worker === worker)
  }

  private onMessage(worker: Worker, event: MessageEvent) {
    const slot = this.slotOf(worker)
    const job = slot?.job
    if (!job || event.data?.id !== job.id) return
    if (event.data.type === 'progress') {
      job.onProgress?.(event.data.progress)
      return
    }
    if (event.data.cancelled) this.finish(worker, new ConvertCancelled())
    else if (event.data.error) this.finish(worker, new Error(event.data.error))
    else this.finish(worker, undefined, event.data.result)
  }

  private finish(worker: Worker, error?: Error, result?: unknown) {
    const slot = this.slotOf(worker)
    const job = slot?.job
    if (!slot || !job) return
    slot.job = null
    if (error && !(error instanceof ConvertCancelled)) slot.itemId = null
    queueMicrotask(() => this.dispatch())
    if (error) job.reject(error)
    else if (result) job.resolve(result)
    else job.reject(new Error('Worker finished without result'))
  }

  /**
   * Give each queued job a free worker, preferring the one already holding that image.
   * A job waits for its own worker while that worker is busy with the same image.
   */
  private dispatch() {
    this.ensureSlots()
    for (const job of [...this.queue]) {
      const own = job.holds ? this.slots.find(s => s.itemId === job.owner) : undefined
      let slot: Slot | undefined
      if (own && !own.job) slot = own
      else if (own?.job?.holds && own.job.owner === job.owner) continue
      else slot = this.slots.find(s => !s.job && !s.itemId) ?? this.leastValuable()
      if (!slot) continue
      this.queue.splice(this.queue.indexOf(job), 1)
      void this.start(slot, job)
    }
  }

  /** A free worker whose held image matters least: not the one being looked at. */
  private leastValuable(): Slot | undefined {
    const free = this.slots.filter(s => !s.job)
    return free.find(s => s.itemId !== this.focus) ?? free[0]
  }

  private async start(slot: Slot, job: Job) {
    slot.job = job
    if (job.message) {
      try {
        slot.worker.postMessage({ id: job.id, type: job.message.type, data: job.message.data }, job.message.transfer)
      } catch (error) {
        this.finish(slot.worker, error instanceof Error ? error : new Error('Could not reach the worker'))
      }
      return
    }
    if (job.holds) slot.itemId = job.owner
    let buffer: ArrayBuffer
    try {
      buffer = await job.file!.arrayBuffer()
    } catch (error) {
      this.finish(slot.worker, error instanceof Error ? error : new Error('Could not read the file'))
      return
    }
    if (slot.job !== job) return
    try {
      slot.worker.postMessage(
        { id: job.id, type: 'convert', data: { buffer, itemId: job.holds ? job.owner : null, opts: toRaw(job.opts) } },
        [buffer]
      )
    } catch (error) {
      this.finish(slot.worker, error instanceof Error ? error : new Error('Could not reach the worker'))
    }
  }

  /**
   * Convert a file. With `itemId`, the worker keeps that image's steps so the next change to it
   * is quick; without one, it is a one-off. `urgent` jobs go to the front of the queue.
   */
  convert(
    file: File,
    opts: ImageConvertOpts,
    { itemId, onProgress, urgent = false }: { itemId?: string; onProgress?: (progress: number) => void; urgent?: boolean } = {}
  ): Promise<ImageConvertResult> {
    return new Promise((resolve, reject) => {
      const job: Job = {
        id: this.nextId++,
        owner: itemId ?? null,
        holds: itemId !== undefined,
        file,
        opts,
        resolve: resolve as (result: unknown) => void,
        reject,
        onProgress
      }
      if (urgent) this.queue.unshift(job)
      else this.queue.push(job)
      this.dispatch()
    })
  }

  /** Encode one band of shared pixels. Jumps the queue: it is for the picture on screen. */
  strip(owner: string, data: StripJob): Promise<ArrayBuffer> {
    return this.oneOff(owner, { type: 'strip', data, transfer: [] })
  }

  /** Decode bytes the browser can't show (JPEG XL) to a bitmap. */
  show(owner: string, buffer: ArrayBuffer): Promise<ImageBitmap> {
    return this.oneOff(owner, { type: 'show', data: { buffer }, transfer: [buffer] })
  }

  private oneOff<T>(owner: string, message: NonNullable<Job['message']>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.queue.unshift({ id: this.nextId++, owner, holds: false, message, resolve: resolve as (result: unknown) => void, reject })
      this.dispatch()
    })
  }

  /** Load an encoder in every worker before it is needed, so the first file isn't slow. */
  warm(format: string) {
    this.ensureSlots()
    for (const slot of this.slots) slot.worker.postMessage({ id: -1, type: 'warm', data: { format } })
  }

  /**
   * Stop work on an image that is out of date. Queued jobs are dropped; a running one stops at
   * its next step, or at once (by replacing the worker) when it is in a slow encoder.
   */
  cancel(itemId: string) {
    for (const job of this.queue.filter(j => j.owner === itemId)) {
      this.queue.splice(this.queue.indexOf(job), 1)
      job.reject(new ConvertCancelled())
    }
    const slot = this.slots.find(s => s.job?.holds && s.job.owner === itemId)
    if (!slot?.job) return
    if (slot.job.opts && SLOW.has(slot.job.opts.to) && !slot.job.opts.draft) {
      const job = slot.job
      slot.worker.terminate()
      slot.worker = this.spawn()
      slot.job = null
      slot.itemId = null
      job.reject(new ConvertCancelled())
      queueMicrotask(() => this.dispatch())
    } else {
      slot.worker.postMessage({ id: slot.job.id, type: 'cancel' })
    }
  }
}

export const imageWorkerPool = new ImageWorkerPool()
