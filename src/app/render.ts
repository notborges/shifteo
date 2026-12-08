import type { ImageEdits } from './types'

const bitmaps = new Map<string, Promise<ImageBitmap>>()
const ready = new Map<string, ImageBitmap>()

/** Decoded preview bitmaps, cached by URL. */
export function loadBitmap(url: string): Promise<ImageBitmap> {
  let pending = bitmaps.get(url)
  if (!pending) {
    pending = fetch(url).then(r => r.blob()).then(blob => createImageBitmap(blob))
    pending.then(b => ready.set(url, b), () => bitmaps.delete(url))
    bitmaps.set(url, pending)
  }
  return pending
}

/** The bitmap, if it is already decoded: lets a redraw happen in the same frame as the change. */
export function peekBitmap(url: string): ImageBitmap | null {
  return ready.get(url) ?? null
}

export function forgetBitmap(url: string | null | undefined) {
  if (!url) return
  const pending = bitmaps.get(url)
  bitmaps.delete(url)
  ready.delete(url)
  pending?.then(b => b.close()).catch(() => undefined)
}

/**
 * Draw the preview with the item's rotation and flips (and optionally its crop) applied,
 * matching the order the worker uses: rotate, flip, then crop.
 */
export function drawEdited(
  canvas: HTMLCanvasElement,
  bitmap: ImageBitmap,
  edits: Pick<ImageEdits, 'rotation' | 'flipH' | 'flipV' | 'crop'>,
  options: { applyCrop: boolean; maxEdge?: number }
) {
  const quarter = edits.rotation === 90 || edits.rotation === 270
  const fullW = quarter ? bitmap.height : bitmap.width
  const fullH = quarter ? bitmap.width : bitmap.height

  const crop = options.applyCrop && edits.crop ? edits.crop : { x: 0, y: 0, width: 1, height: 1 }
  const regionW = fullW * crop.width
  const regionH = fullH * crop.height
  const maxEdge = options.maxEdge ?? 4096
  const scale = Math.min(1, maxEdge / Math.max(regionW, regionH))

  canvas.width = Math.max(1, Math.round(regionW * scale))
  canvas.height = Math.max(1, Math.round(regionH * scale))

  // Matches the context the tone and effects passes read back from (the first request fixes it).
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.save()
  ctx.scale(scale, scale)
  ctx.translate(-crop.x * fullW, -crop.y * fullH)
  ctx.translate(fullW / 2, fullH / 2)
  ctx.scale(edits.flipH ? -1 : 1, edits.flipV ? -1 : 1)
  ctx.rotate((edits.rotation * Math.PI) / 180)
  ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2)
  ctx.restore()
}
