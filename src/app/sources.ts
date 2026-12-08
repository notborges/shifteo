import { markRaw } from 'vue'
import { imageWorkerPool } from '@/workers/workerPool'

/* Turning files into something the page can show: SVG drawn to PNG, formats the browser can't
   draw decoded by a worker, and thumbnails. */

/** Draw an SVG to a PNG at its own size, or twice that for small icons so they stay crisp. */
export async function rasterizeSvg(file: File): Promise<File> {
  const text = await file.text()
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
  const el = doc.documentElement
  const viewBox = el.getAttribute('viewBox')?.split(/[\s,]+/).map(Number)
  let w = parseFloat(el.getAttribute('width') || '0')
  let h = parseFloat(el.getAttribute('height') || '0')
  if ((!w || !h) && viewBox?.length === 4) {
    const ratio = viewBox[2]! / viewBox[3]!
    if (!w && !h) { w = viewBox[2]!; h = viewBox[3]! }
    else if (!w) w = h * ratio
    else h = w / ratio
  }
  if (!w || !h) { w = 1024; h = 1024 }
  const scale = Math.max(w, h) < 512 ? 2 : 1
  const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('Could not draw the SVG')
    return new File([blob], file.name.replace(/\.svg$/i, '.png'), { type: 'image/png' })
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Whether this browser can draw a kind of image, learned once per kind (`in:jxl`, `out:avif`…). */
const displayable = new Map<string, boolean>()

export function knownDisplayable(key: string): boolean | undefined {
  return displayable.get(key)
}

export async function canDisplay(blob: Blob, key: string): Promise<boolean> {
  const known = displayable.get(key)
  if (known !== undefined) return known
  try {
    const bitmap = await createImageBitmap(blob)
    bitmap.close()
    displayable.set(key, true)
    return true
  } catch {
    displayable.set(key, false)
    return false
  }
}

/**
 * A quick, unoptimised PNG of an image the browser can't show (JPEG XL, HEIC, TIFF…),
 * for the screen only. The file you download is untouched.
 */
export async function decodeToPng(blob: Blob, name: string): Promise<Blob> {
  const file = new File([blob], name, { type: blob.type })
  const res = await imageWorkerPool.convert(markRaw(file), { to: 'png', draft: true })
  return res.blob
}

/** A square, centred thumbnail, `size` CSS pixels wide, scaled by the browser in one step. */
export async function thumbnailFrom(bitmap: ImageBitmap, size: number): Promise<string> {
  const side = Math.min(bitmap.width, bitmap.height)
  const sx = (bitmap.width - side) / 2
  const sy = (bitmap.height - side) / 2
  const px = size * 2
  const small = await createImageBitmap(bitmap, sx, sy, side, side, { resizeWidth: px, resizeHeight: px, resizeQuality: 'high' })
  const canvas = new OffscreenCanvas(px, px)
  canvas.getContext('2d')!.drawImage(small, 0, 0)
  small.close()
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.82 })
  return URL.createObjectURL(blob)
}
