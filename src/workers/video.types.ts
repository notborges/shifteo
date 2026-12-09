import type { EncodePlan, Support, VideoInfo } from '@/app/video/plan'

export type VideoRequest =
  | { type: 'open'; id: number; file: File }
  | { type: 'support'; id: number }
  | { type: 'frame'; id: number; time: number }
  | { type: 'strip'; id: number; count: number; height: number }
  | { type: 'preview'; id: number; time: number; plan: EncodePlan }
  | { type: 'export'; id: number; plan: EncodePlan; name: string }
  | { type: 'cancel'; id: number; target: number }
  | { type: 'close'; id: number }

export interface PreviewResult {
  frame: ImageBitmap
  /** Time of the frame, in the original */
  time: number
}

export interface ExportResult {
  file: File
  /** The sound was asked for but couldn't be made in this browser */
  droppedAudio: boolean
}

export type VideoResponse =
  | { id: number; ok: true; value: VideoInfo | Support | ImageBitmap | ImageBitmap[] | PreviewResult | ExportResult | null }
  | { id: number; ok: false; error: string; code: VideoErrorCode }
  | { id: number; progress: number }

/** What went wrong, for the message the person sees. */
export type VideoErrorCode = 'cancelled' | 'unreadable' | 'no-video' | 'cant-decode' | 'cant-encode' | 'failed'
