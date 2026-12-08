import { onBeforeUnmount, watch, type Ref } from 'vue'
import { applyEffect } from '@/app/effects'
import { hasEffect } from '@/app/output'
import { applyTone, hasTone } from '@/app/pixels'
import { drawEdited, loadBitmap, peekBitmap } from '@/app/render'
import type { CropFraction, WorkItem } from '@/app/types'

/*
 * The result side's base layer always holds the newest pixels for the edits on screen: the
 * edits drawn live the moment they change, then the strip preview when it lands. The finished
 * file fades in on top of it, so nothing older ever shows through.
 */

/** Largest canvas edge drawn, in device pixels. */
const MAX_EDGE = 4096
/** A quick pass while an effect is changing is at most this many CSS pixels on its long side. */
const QUICK_EDGE = 1024
/** The full-size pass waits this long after the last change. */
const FINE_DELAY_MS = 180

export function useLivePaint(options: {
  item: Ref<WorkItem | null>
  canvas: Ref<HTMLCanvasElement | null>
  /** Whether the result side is showing at all. */
  showing: Ref<boolean>
  /** The look the screen should show now; see `lookKey`. */
  look: Ref<string>
  /** The part of the picture that ends up in the file. */
  crop: Ref<CropFraction | null>
  output: Ref<{ width: number; height: number } | null>
  stage: Ref<{ w: number; h: number }>
}) {
  const { item, canvas, showing, look, crop, output, stage } = options

  let token = 0
  let resizeRaf = 0
  let quickRaf = 0
  let fineTimer: ReturnType<typeof setTimeout> | null = null
  /** What the base layer holds: a strip preview's pixels are kept until the look changes. */
  let base: { id: string; look: string; frame: ImageBitmap | null } | null = null

  function paint() {
    const it = item.value
    const el = canvas.value
    if (!it?.previewUrl || !el || !showing.value) return
    const r = it.result
    if (r?.frame && r.look === look.value) {
      if (base?.frame === r.frame) return
      token++
      el.width = r.frame.width
      el.height = r.frame.height
      el.getContext('2d', { willReadFrequently: true })?.drawImage(r.frame, 0, 0)
      base = { id: it.id, look: look.value, frame: r.frame }
      return
    }
    // The finished file is fading in over a strip preview of the same look: leave it there.
    if (base?.frame && base.id === it.id && base.look === look.value) return
    base = { id: it.id, look: look.value, frame: null }

    const mine = ++token
    const later = (bitmap: ImageBitmap, quick = false) => {
      if (mine === token && canvas.value) draw(canvas.value, bitmap, quick)
    }
    // Draw in this same frame when the picture is already decoded, so the change is instant.
    const bitmap = peekBitmap(it.previewUrl)
    if (!bitmap) {
      loadBitmap(it.previewUrl).then(b => later(b)).catch(error => console.error('[Shifteo] Could not draw the live preview', error))
      return
    }
    if (!hasEffect(it.edits)) {
      draw(el, bitmap)
      return
    }
    // An effect costs a full pass over the file's pixels. While it is changing, draw a quick
    // one at screen size, once a frame; the full-size one follows when the change stops.
    if (fineTimer) clearTimeout(fineTimer)
    if (!quickRaf) {
      quickRaf = requestAnimationFrame(() => {
        quickRaf = 0
        later(bitmap, true)
      })
    }
    fineTimer = setTimeout(() => {
      fineTimer = null
      later(bitmap)
    }, FINE_DELAY_MS)
  }

  function draw(el: HTMLCanvasElement, bitmap: ImageBitmap, quick = false) {
    const it = item.value
    if (!it) return
    const out = output.value
    const effect = hasEffect(it.edits) && out ? it.edits.effect : null
    const stageEdge = Math.max(stage.value.w, stage.value.h)
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    // Effects are drawn at the file's own size, so dots and characters match it; the quick
    // pass while something is moving is a rough one at screen size.
    const maxEdge = !effect ? Math.min(MAX_EDGE, Math.max(64, Math.round(stageEdge * dpr)))
      : quick ? Math.max(64, Math.min(QUICK_EDGE, Math.round(stageEdge)))
      : Math.min(MAX_EDGE, Math.max(out!.width, out!.height))
    drawEdited(el, bitmap, { ...it.edits, crop: crop.value }, { applyCrop: true, maxEdge })
    if (!hasTone(it.edits) && !effect) return
    const ctx = el.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    let pixels: { data: Uint8ClampedArray<ArrayBufferLike>; width: number; height: number } = ctx.getImageData(0, 0, el.width, el.height)
    pixels = applyTone(pixels, it.edits)
    if (effect) pixels = applyEffect(pixels, effect, el.width / out!.width)
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.data), el.width, el.height), 0, 0)
  }

  // Edits and new previews repaint before the screen updates; zooming repaints on the next frame.
  watch(
    () => [item.value?.id, item.value?.previewUrl, look.value, item.value?.result?.frame, showing.value, canvas.value],
    paint,
    { flush: 'pre', immediate: true }
  )
  watch(
    () => [Math.round(stage.value.w), Math.round(stage.value.h)],
    () => {
      if (resizeRaf) return
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0
        paint()
      })
    }
  )

  onBeforeUnmount(() => {
    cancelAnimationFrame(resizeRaf)
    cancelAnimationFrame(quickRaf)
    if (fineTimer) clearTimeout(fineTimer)
  })
}
