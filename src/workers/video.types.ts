import type { EncodePlan, Support, VideoInfo } from '@/app/video/plan'

export type VideoRequest =
  | { type: 'open'; id: number; clip: string; file: File }
  /** With no clip, what the device makes in general */
  | { type: 'support'; id: number; clip?: string }
  | { type: 'frame'; id: number; clip: string; time: number }
  | { type: 'strip'; id: number; clip: string; count: number; height: number }
  | { type: 'preview'; id: number; clip: string; time: number; plan: EncodePlan }
  | { type: 'export'; id: number; clip: string; plan: EncodePlan; name: string }
  | { type: 'cancel'; id: number; target: number }
  /** With no clip, every clip */
  | { type: 'close'; id: number; clip?: string }

export interface OpenResult {
  info: VideoInfo
  /** For a GIF, the video made of it to play and work from; null for a video. */
  proxy: Blob | null
}

export interface PreviewResult {
  frame: ImageBitmap
  /** Time of the frame, in the original */
  time: number
  /** For an animation, what the frame weighs in the file */
  bytes?: number
}

export interface ExportResult {
  file: File
  /** The sound was asked for but couldn't be made in this browser */
  droppedAudio: boolean
}

export type VideoResponse =
  | { id: number; ok: true; value: OpenResult | Support | ImageBitmap | ImageBitmap[] | PreviewResult | ExportResult | null }
  | { id: number; ok: false; error: string; code: VideoErrorCode }
  | { id: number; progress: number }

/** What went wrong, for the message the person sees. */
export type VideoErrorCode = 'cancelled' | 'unreadable' | 'no-video' | 'cant-decode' | 'cant-encode' | 'failed'
