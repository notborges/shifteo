import type { EncodePlan, Support } from './plan'
import type { ExportResult, OpenResult, PreviewResult, VideoErrorCode, VideoRequest, VideoResponse } from '@/workers/video.types'

/*
 * The page's side of the video worker: each call gets an id and a promise, and a long one can
 * report progress or be cancelled. The worker starts with the first video, so image-only visits
 * never load it.
 */

export class VideoError extends Error {
  constructor(readonly code: VideoErrorCode, message: string) {
    super(message)
  }
}

interface Pending {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  onProgress?: (progress: number) => void
}

type Body<T extends VideoRequest['type']> = Omit<Extract<VideoRequest, { type: T }>, 'id'>
type AnyBody = VideoRequest extends infer R ? (R extends unknown ? Omit<R, 'id'> : never) : never

let worker: Worker | null = null
const pending = new Map<number, Pending>()
let nextId = 1

function start(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('../../workers/video.worker.ts', import.meta.url), { type: 'module' })
  worker.addEventListener('message', (event: MessageEvent<VideoResponse>) => {
    const message = event.data
    const job = pending.get(message.id)
    if (!job) return
    if ('progress' in message) {
      job.onProgress?.(message.progress)
      return
    }
    pending.delete(message.id)
    if (message.ok) job.resolve(message.value)
    else job.reject(new VideoError(message.code, message.error))
  })
  worker.addEventListener('error', (event) => {
    console.error('[Shifteo] Video worker stopped', event.message)
    for (const job of pending.values()) job.reject(new VideoError('failed', event.message || 'worker error'))
    pending.clear()
    worker = null
  })
  return worker
}

function call<T>(body: AnyBody, onProgress?: (p: number) => void): { id: number; done: Promise<T> } {
  const id = nextId++
  const done = new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (value: unknown) => void, reject, onProgress })
  })
  start().postMessage({ ...body, id } as VideoRequest)
  return { id, done }
}

export const videoWorker = {
  open(clip: string, file: File) {
    return call<OpenResult>({ type: 'open', clip, file } satisfies Body<'open'>).done
  },
  /** What the encoders can make, for a clip or, with none named, in general. */
  support(clip?: string) {
    return call<Support>({ type: 'support', clip } satisfies Body<'support'>).done
  },
  frame(clip: string, time: number) {
    return call<ImageBitmap | null>({ type: 'frame', clip, time } satisfies Body<'frame'>).done
  },
  strip(clip: string, count: number, height: number) {
    return call<ImageBitmap[]>({ type: 'strip', clip, count, height } satisfies Body<'strip'>).done
  },
  preview(clip: string, time: number, plan: EncodePlan) {
    return call<PreviewResult>({ type: 'preview', clip, time, plan } satisfies Body<'preview'>)
  },
  export(clip: string, plan: EncodePlan, name: string, onProgress: (p: number) => void) {
    return call<ExportResult>({ type: 'export', clip, plan, name } satisfies Body<'export'>, onProgress)
  },
  cancel(id: number) {
    if (!worker || !pending.has(id)) return Promise.resolve(null)
    return call<null>({ type: 'cancel', target: id } satisfies Body<'cancel'>).done
  },
  close(clip?: string) {
    if (!worker) return Promise.resolve(null)
    return call<null>({ type: 'close', clip } satisfies Body<'close'>).done
  }
}
