import { computed, reactive, ref, watch, type Ref } from 'vue'

/*
 * Where the picture sits in the viewer: fitted, at 100% (one file pixel to one screen pixel),
 * or zoomed by pinch or ⌘-scroll, and panned when it is bigger than the room.
 */

/** Room kept clear for the labels above and the controls below the picture. */
const ROOM = { top: 60, bottom: 56, side: 24 }
/** A phone's screen keeps less, with smaller labels, so the picture gets the width. */
const NARROW_ROOM = { top: 52, bottom: 46, side: 12 }
const NARROW = 560
/** Small pictures may be enlarged this much to fit, so a 32 px icon isn't a speck. */
const MAX_FIT_ENLARGE = 8
const MIN_ZOOM = 0.1
const MAX_ZOOM = 16
/** Zooming stops before the stage passes this many CSS pixels on its long side. */
const MAX_STAGE_PX = 24000

interface Size {
  width: number
  height: number
}

export function useStage(options: {
  viewport: Ref<HTMLElement | null>
  /** The size of what is drawn: the original, or the turned picture while cropping. */
  frame: Ref<Size | null>
  /** The frame's size, in screen pixels, when the result is at 100%. */
  actualFrame: Ref<{ w: number; h: number } | null>
  /** Cropping always fits, so the whole picture can be cropped. */
  fitOnly: Ref<boolean>
}) {
  const { viewport, frame, actualFrame, fitOnly } = options
  const view = reactive({ w: 0, h: 0 })
  const zoom = ref<'fit' | 'actual' | 'custom'>('fit')
  /** Screen pixels per output pixel when zoom is 'custom'. */
  const level = ref(1)
  const pan = reactive({ x: 0, y: 0 })

  const room = computed(() => (view.w && view.w < NARROW ? NARROW_ROOM : ROOM))
  const roomH = computed(() => Math.max(40, view.h - room.value.top - room.value.bottom))

  const fitScale = computed(() => {
    const n = frame.value
    if (!n || !view.w) return 1
    const s = Math.min(Math.max(40, view.w - room.value.side * 2) / n.width, roomH.value / n.height)
    const small = n.width <= 256 && n.height <= 256
    return Math.min(s, small ? MAX_FIT_ENLARGE : 1)
  })

  const size = computed(() => {
    const n = frame.value
    if (!n) return { w: 0, h: 0 }
    const actual = actualFrame.value
    if (zoom.value === 'actual' && !fitOnly.value && actual) return actual
    if (zoom.value === 'custom' && !fitOnly.value && actual) {
      return { w: actual.w * level.value, h: actual.h * level.value }
    }
    return { w: n.width * fitScale.value, h: n.height * fitScale.value }
  })

  const left = computed(() => (view.w - size.value.w) / 2 + pan.x)
  const top = computed(() => room.value.top + (roomH.value - size.value.h) / 2 + pan.y)
  const style = computed(() => ({
    width: `${size.value.w}px`,
    height: `${size.value.h}px`,
    transform: `translate(${left.value}px, ${top.value}px)`
  }))

  /** Enlarged past twice its pixels, the picture is drawn as sharp squares rather than blurred. */
  const pixelated = computed(() => {
    const actual = actualFrame.value
    return !!actual && size.value.w / actual.w > 2
  })
  const canPan = computed(() => size.value.w > view.w - room.value.side * 2 + 1 || size.value.h > roomH.value + 1)
  const zoomPct = computed(() => Math.round(level.value * 100))

  function clampPan() {
    const maxX = Math.max(0, (size.value.w - view.w) / 2 + room.value.side)
    const maxY = Math.max(0, (size.value.h - roomH.value) / 2 + 16)
    pan.x = Math.max(-maxX, Math.min(maxX, pan.x))
    pan.y = Math.max(-maxY, Math.min(maxY, pan.y))
  }

  function setZoom(next: 'fit' | 'actual') {
    zoom.value = next
    pan.x = 0
    pan.y = 0
  }

  function toggleZoom() {
    setZoom(zoom.value === 'fit' ? 'actual' : 'fit')
  }

  /** Pinch on a trackpad (or ⌘/Ctrl + scroll) zooms around the pointer. */
  function onWheel(event: WheelEvent) {
    const base = actualFrame.value
    if (!(event.ctrlKey || event.metaKey) || fitOnly.value || !base || !viewport.value) return
    event.preventDefault()
    const current = size.value.w / base.w
    const most = Math.min(MAX_ZOOM, MAX_STAGE_PX / Math.max(base.w, base.h))
    const next = Math.max(MIN_ZOOM, Math.min(most, current * Math.exp(-event.deltaY * 0.01)))
    const rect = viewport.value.getBoundingClientRect()
    const cx = event.clientX - rect.left
    const cy = event.clientY - rect.top
    // Keep the point under the pointer where it is.
    const u = (cx - left.value) / size.value.w
    const v = (cy - top.value) / size.value.h
    level.value = next
    zoom.value = Math.abs(next - 1) < 0.02 ? 'actual' : 'custom'
    const w = base.w * next
    const h = base.h * next
    pan.x = cx - u * w - (view.w - w) / 2
    pan.y = cy - v * h - room.value.top - (roomH.value - h) / 2
    clampPan()
  }

  let observer: ResizeObserver | null = null
  function observe() {
    observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      view.w = entry.contentRect.width
      view.h = entry.contentRect.height
    })
    if (viewport.value) observer.observe(viewport.value)
  }
  function disconnect() {
    observer?.disconnect()
  }

  watch(() => [view.w, view.h, zoom.value], clampPan)

  return { view, zoom, pan, size, left, top, style, pixelated, canPan, zoomPct, clampPan, setZoom, toggleZoom, onWheel, observe, disconnect }
}
