<template>
  <section
    ref="viewport"
    class="viewer"
    :class="{
      'is-pannable': stage.canPan.value,
      'is-panning': panning,
      'is-scrubbing': scrubbing,
      'is-busy': busy
    }"
    :aria-label="t('video.view.label')"
    @pointerdown="onPointerDown"
    @wheel="stage.onWheel"
    @dblclick="onDoubleClick"
  >
    <template v-if="vs.info && vs.status === 'ready'">
      <div class="stage" :style="stage.style.value">
        <div class="layer">
          <video
            v-if="vs.url && vs.playable"
            ref="original"
            class="layer__media"
            :class="{ pixelated }"
            :src="vs.url"
            :muted="!vs.settings.sound"
            playsinline
            preload="auto"
            disablepictureinpicture
            @error="onOriginalError"
          />
          <canvas v-else ref="originalCanvas" class="layer__media" :class="{ pixelated }" />
        </div>

        <div v-if="split" class="layer layer--after" :class="{ 'is-animated': splitAnimated }" :style="{ clipPath: `inset(0 0 0 ${afterInset}px)` }">
          <video
            v-if="made"
            ref="result"
            class="layer__media"
            :class="{ pixelated }"
            :src="made.url"
            muted
            playsinline
            preload="auto"
            disablepictureinpicture
          />
          <canvas v-show="!made && previewShown" ref="previewCanvas" class="layer__media" :class="{ pixelated }" />
          <Transition name="fade">
            <div v-if="cut" class="cut" :style="{ '--inset': `${afterInset}px` }"><span>{{ t('video.view.cut') }}</span></div>
          </Transition>
        </div>
      </div>

      <div v-if="split" class="divider" :class="{ 'is-animated': splitAnimated }" :style="dividerStyle">
        <span class="divider__line" aria-hidden="true" />
        <button
          v-tip="scrubbing ? null : { text: t('compare.drag'), hint: t('compare.dragHint') }"
          type="button"
          class="divider__grip"
          role="slider"
          :aria-label="t('compare.position')"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="Math.round(splitFrac * 100)"
          :aria-valuetext="t('compare.positionText', { n: Math.round(splitFrac * 100) })"
          @pointerdown.stop="startSplit"
          @dblclick.stop="animateSplitTo(0.5)"
          @keydown="onSplitKey"
        >
          <Icon name="grip" />
        </button>
      </div>

      <div class="glass tag tag--left" :style="{ opacity: split && splitFrac < 0.2 ? 0.35 : 1 }">
        <span class="tag__title">{{ t('compare.original') }}</span>
        <span class="tag__meta num">{{ sourceLabel }} · {{ formatBytes(vs.file?.size ?? 0) }}<span class="tag__dim"> · {{ vs.info.width }} × {{ vs.info.height }}</span></span>
      </div>

      <div class="glass tag tag--right" :style="{ opacity: split && splitFrac > 0.8 ? 0.35 : 1 }">
        <span class="tag__title"><span class="tag__dot" aria-hidden="true" />{{ rightTitle }}</span>
        <span class="tag__meta num">{{ rightMeta }}<span v-if="rightDims" class="tag__dim"> · {{ rightDims }}</span></span>
      </div>

      <div class="screen-bar screen-bar--bottom" @pointerdown.stop>
        <span v-if="hint" class="glass screen-hint" :class="{ 'screen-hint--warn': hdrWarning }">{{ hint }}</span>
        <div class="glass chips" role="radiogroup" :aria-label="t('compare.zoom')">
          <button v-tip="{ text: t('compare.fitTip'), keys: ['Z'] }" type="button" role="radio" class="chip" :aria-checked="stage.zoom.value === 'fit'" @click="stage.setZoom('fit')">{{ t('compare.fit') }}</button>
          <button v-tip="{ text: t('compare.actual'), keys: ['Z'], hint: t('compare.actualHint') }" type="button" role="radio" class="chip num" :aria-checked="stage.zoom.value === 'actual'" @click="stage.setZoom('actual')">100%</button>
          <span v-if="stage.zoom.value === 'custom'" class="chip chip--readout num" aria-live="polite">{{ stage.zoomPct.value }}%</span>
        </div>
      </div>
    </template>

    <div v-else-if="vs.status === 'opening'" class="state">
      <span class="state__dot" aria-hidden="true" />
      <p>{{ t('video.view.opening', { name: vs.file?.name ?? '' }) }}</p>
    </div>

    <div v-else-if="vs.status === 'error'" class="state state--error" role="alert">
      <Icon name="alert" class="state__icon" />
      <p class="state__title">{{ vs.errorTitle || t('video.errors.openFailed') }}</p>
      <p class="state__text">{{ vs.error }}</p>
      <!-- Another file won't help when it's the browser or the device that can't. -->
      <RouterLink v-if="!canRetry" class="primary" :to="href('/')"><Icon name="image" />{{ t('video.errors.toImages') }}</RouterLink>
      <button v-else-if="vs.clips.length > 1" class="primary" type="button" @click="vs.selectedId && vs.remove(vs.selectedId)"><Icon name="x" />{{ t('video.bar.remove') }}</button>
      <button v-else class="primary" type="button" @click="replace"><Icon name="plus" />{{ t('video.bar.replace') }}</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { href, t } from '@/i18n'
import Icon from '../Icon.vue'
import { RouterLink } from 'vue-router'
import { useStage } from '../compare/useStage'
import { useVideo } from '@/app/stores/video'
import { videoWorker } from '@/app/video/client'
import { codecLabel, containerLabel, formatLabel } from '@/app/video/labels'
import { formatBytes } from '@/app/output'
import { onCommand } from '@/app/commands'
import { dragWith } from '@/app/pointer'

const emit = defineEmits<{ (e: 'choose'): void }>()

const vs = useVideo()
const viewport = ref<HTMLElement | null>(null)
const original = ref<HTMLVideoElement | null>(null)
const originalCanvas = ref<HTMLCanvasElement | null>(null)
const result = ref<HTMLVideoElement | null>(null)
const previewCanvas = ref<HTMLCanvasElement | null>(null)
const panning = ref(false)
const scrubbing = ref(false)
const splitFrac = ref(0.5)
const splitAnimated = ref(false)

/* Geometry: the original as it's shown, and the export's size for 100%. */

const frame = computed(() => (vs.info ? { width: vs.info.width, height: vs.info.height } : null))
const actualFrame = computed(() => (vs.plan ? { w: vs.plan.width, h: vs.plan.height } : null))
const stage = useStage({ viewport, frame, actualFrame, fitOnly: computed(() => false) })
const pixelated = computed(() => stage.pixelated.value)

onMounted(() => {
  stage.observe()
  window.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  stage.disconnect()
  window.removeEventListener('keydown', onKey)
  stopLoop()
  if (splitTimer) clearTimeout(splitTimer)
})

onCommand((name) => {
  if (name === 'zoom') stage.toggleZoom()
})

watch(() => vs.file, () => stage.setZoom('fit'))

/* What the right side shows */

/**
 * The export on hand, when it was made from the settings on screen. A GIF or WebP isn't a video
 * to play beside the original: its preview frame shows how it looks.
 */
const animated = computed(() => !!vs.plan?.frameRate)
const soundOnly = computed(() => vs.plan?.container === 'm4a')
const made = computed(() => (vs.current && !animated.value && !soundOnly.value ? vs.made : null))
const madeSize = computed(() => (vs.current ? vs.made?.size ?? null : null))
const copying = computed(() => vs.plan?.copy ?? false)
const previewShown = computed(() => {
  const p = vs.preview
  const fps = vs.info?.fps || 30
  return !!p && p.look === vs.look && Math.abs(p.time - vs.time) < 0.6 / fps
})
/** Outside the part that's kept: the export won't have this moment. */
const cut = computed(() => vs.trimmed && (vs.time < vs.trim.start - 0.01 || vs.time > vs.trim.end + 0.01))
/** Playing compares only once there's an export to play beside it. */
const split = computed(() => !soundOnly.value && (!vs.playing || !!made.value))
const busy = computed(() => vs.previewing || vs.exportStatus === 'running')

const formatName = computed(() => formatLabel(vs.settings.format))
const canRetry = computed(() => vs.errorKind === 'file')
/** "MOV · H.264", or just "GIF" when the file's format and codec go by one name. */
const sourceLabel = computed(() => {
  if (!vs.info) return ''
  const container = containerLabel(vs.info)
  const codec = codecLabel(vs.info.codec)
  return container === codec ? container : `${container} · ${codec}`
})

/** The one video couldn't open: let it go, and pick another. */
function replace() {
  if (vs.selectedId) vs.remove(vs.selectedId)
  emit('choose')
}
const rightTitle = computed(() => (madeSize.value !== null ? `${t('video.view.exported')} · ${formatName.value}` : formatName.value))

const rightMeta = computed(() => {
  if (soundOnly.value) {
    const size = madeSize.value ?? vs.estimate
    return `${t('video.view.soundOnly')}${size !== null ? ` · ${madeSize.value === null ? '≈ ' : ''}${formatBytes(size)}` : ''}`
  }
  if (madeSize.value !== null && (made.value || !vs.playing)) return formatBytes(madeSize.value)
  if (vs.playing) return t('video.view.paused')
  if (copying.value) return t('video.view.unchanged')
  if (!previewShown.value) return t('video.view.making')
  return `${t('video.view.preview')}${vs.estimate !== null ? ` · ≈ ${formatBytes(vs.estimate)}` : ''}`
})

const rightDims = computed(() => {
  if (soundOnly.value || (vs.playing && !made.value)) return ''
  const plan = vs.plan
  return plan ? `${plan.width} × ${plan.height}` : ''
})

const hdrWarning = computed(() => !!vs.info?.hdr && !copying.value)
const hint = computed(() => {
  if (hdrWarning.value) return t('video.view.hdr')
  if (stage.canPan.value) return t('compare.hintPan')
  if (soundOnly.value) return t('video.view.hintSound')
  return t('video.view.hint')
})

/* The paused frame, as the export would make it. */

function drawBitmap(canvas: HTMLCanvasElement | null, bitmap: ImageBitmap | null) {
  if (!canvas || !bitmap) return
  if (canvas.width !== bitmap.width || canvas.height !== bitmap.height) {
    canvas.width = bitmap.width
    canvas.height = bitmap.height
  }
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
}

watch(() => [vs.preview, previewCanvas.value] as const, ([p]) => drawBitmap(previewCanvas.value, p?.bitmap ?? null), { flush: 'post' })

/* Playing, and moving to a moment */

let raf = 0
function stopLoop() {
  if (raf) cancelAnimationFrame(raf)
  raf = 0
}

/** Put the export at the same moment as the original. */
function syncResult(hard = false) {
  const el = result.value
  if (!el || !made.value) return
  const want = Math.max(0, vs.time - vs.trim.start)
  if (hard || Math.abs(el.currentTime - want) > 0.12) el.currentTime = want
}

function loop() {
  const el = original.value
  if (!el) return
  vs.seek(el.currentTime)
  syncResult()
  if (el.currentTime >= vs.trim.end - 0.02 || el.ended) {
    vs.playing = false
    return
  }
  raf = requestAnimationFrame(loop)
}

watch(() => vs.playing, async (on) => {
  const el = original.value
  if (!on) {
    stopLoop()
    el?.pause()
    result.value?.pause()
    vs.schedulePreview()
    return
  }
  if (!el) {
    vs.playing = false
    return
  }
  // Play the part being kept, from its start when the playhead is outside it or at its end.
  if (vs.time < vs.trim.start || vs.time >= vs.trim.end - 0.05) vs.seek(vs.trim.start)
  el.currentTime = vs.time
  syncResult(true)
  try {
    await el.play()
    if (made.value) void result.value?.play().catch(() => undefined)
    stopLoop()
    raf = requestAnimationFrame(loop)
  } catch {
    vs.playing = false
  }
})

/* Paused: every move of the playhead moves the videos, and the preview follows when it stops. */
watch(() => vs.time, (time) => {
  if (vs.playing) return
  const el = original.value
  if (el && Math.abs(el.currentTime - time) > 0.001) el.currentTime = time
  syncResult(true)
  if (!vs.playable) void drawOriginalFrame(time)
  vs.schedulePreview()
})

watch(made, () => nextTick(() => syncResult(true)))
watch(original, (el) => {
  if (el) el.currentTime = vs.time
})

/* A file the browser can't play itself is drawn frame by frame from the worker. */
function onOriginalError() {
  vs.playable = false
  vs.playing = false
  void nextTick(() => drawOriginalFrame(vs.time))
}

let frameToken = 0
async function drawOriginalFrame(time: number) {
  const token = ++frameToken
  try {
    const id = vs.selectedId
    if (!id) return
    const bitmap = await videoWorker.frame(id, time)
    if (token !== frameToken || !bitmap) {
      bitmap?.close()
      return
    }
    drawBitmap(originalCanvas.value, bitmap)
    bitmap.close()
  } catch (error) {
    console.warn('[Shifteo] Could not draw the frame', error)
  }
}

/* Keys: space plays, I and O set the part to keep, the arrows step through it. */

function onKey(event: KeyboardEvent) {
  if (event.metaKey || event.ctrlKey || event.altKey || !vs.info || vs.status !== 'ready') return
  const target = event.target instanceof Element ? event.target : null
  if (target?.closest('input, textarea, select, [role="dialog"], [contenteditable="true"]')) return
  const onControl = !!target?.closest('button, [role="slider"], [role="radiogroup"], [role="menu"]')
  const step = 1 / (vs.info.fps || 30)
  switch (event.key) {
    case ' ':
      if (onControl && !target?.closest('.video-play')) return
      vs.playing = !vs.playing
      break
    case 'k':
      vs.playing = !vs.playing
      break
    case 'i':
      vs.setTrim(vs.time, vs.trim.end)
      break
    case 'o':
      vs.setTrim(vs.trim.start, vs.time)
      break
    case ',':
      vs.playing = false
      vs.seek(vs.time - step)
      break
    case '.':
      vs.playing = false
      vs.seek(vs.time + step)
      break
    case 'ArrowLeft':
    case 'ArrowRight':
      if (onControl) return
      vs.seek(vs.time + (event.key === 'ArrowRight' ? 1 : -1) * (event.shiftKey ? 5 : 1))
      break
    default:
      return
  }
  event.preventDefault()
}

/* Split */

const splitX = computed(() => Math.round(splitFrac.value * stage.view.w))
const afterInset = computed(() => Math.max(0, Math.min(stage.size.value.w, splitX.value - stage.left.value)))

const dividerStyle = computed(() => {
  const top = Math.max(8, stage.top.value - 14)
  const bottom = Math.min(stage.view.h - 8, stage.top.value + stage.size.value.h + 14)
  return { transform: `translateX(${splitX.value}px)`, top: `${top}px`, height: `${Math.max(0, bottom - top)}px` }
})

function setSplitFromX(clientX: number) {
  const rect = viewport.value!.getBoundingClientRect()
  splitFrac.value = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
}

const SPLIT_ANIMATION_MS = 320
let splitTimer: ReturnType<typeof setTimeout> | null = null
function animateSplitTo(frac: number) {
  splitAnimated.value = true
  splitFrac.value = frac
  if (splitTimer) clearTimeout(splitTimer)
  splitTimer = setTimeout(() => { splitAnimated.value = false }, SPLIT_ANIMATION_MS)
}

function startSplit(event: PointerEvent) {
  scrubbing.value = true
  dragWith(event.currentTarget as HTMLElement, event.pointerId, e => setSplitFromX(e.clientX), () => { scrubbing.value = false })
}

function onSplitKey(event: KeyboardEvent) {
  const step = event.shiftKey ? 0.1 : 0.02
  if (event.key === 'ArrowLeft') splitFrac.value = Math.max(0, splitFrac.value - step)
  else if (event.key === 'ArrowRight') splitFrac.value = Math.min(1, splitFrac.value + step)
  else if (event.key === 'Home') animateSplitTo(0)
  else if (event.key === 'End') animateSplitTo(1)
  else return
  event.preventDefault()
  event.stopPropagation()
}

/* Pointer on the picture: pan when zoomed in, otherwise press to move the split and drag to scrub. */

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0 || !vs.info) return
  if ((event.target as HTMLElement).closest('.screen-bar, .divider, .tag, .state')) return
  const el = viewport.value!

  if (stage.canPan.value) {
    panning.value = true
    const start = { x: event.clientX, y: event.clientY, px: stage.pan.x, py: stage.pan.y }
    dragWith(el, event.pointerId, (e) => {
      stage.pan.x = start.px + (e.clientX - start.x)
      stage.pan.y = start.py + (e.clientY - start.y)
      stage.clampPan()
    }, () => { panning.value = false })
    return
  }

  if (!split.value || event.pointerType === 'touch') return
  const rect = el.getBoundingClientRect()
  animateSplitTo(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)))
  scrubbing.value = true
  dragWith(el, event.pointerId, (e) => {
    splitAnimated.value = false
    setSplitFromX(e.clientX)
  }, () => { scrubbing.value = false })
}

function onDoubleClick(event: MouseEvent) {
  if ((event.target as HTMLElement).closest('.screen-bar, .divider, .tag, .state')) return
  stage.toggleZoom()
}
</script>

<style scoped>
.viewer {
  position: absolute;
  inset: 0;
  overflow: hidden;
  color: var(--screen-ink);
  user-select: none;
  -webkit-user-select: none;
  touch-action: pan-y;
}

.viewer.is-pannable {
  cursor: grab;
  touch-action: none;
}

.viewer.is-panning {
  cursor: grabbing;
}

.viewer.is-scrubbing {
  cursor: ew-resize;
}

.stage {
  position: absolute;
  top: 0;
  left: 0;
  background: #000;
  will-change: transform;
}

.layer {
  position: absolute;
  inset: 0;
}

.layer--after.is-animated {
  transition: clip-path 300ms var(--ease);
}

.layer__media {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: fill;
  pointer-events: none;
}

.pixelated {
  image-rendering: pixelated;
}

/* A moment the export won't have: the right side goes dark and says so. */
.cut {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: repeating-linear-gradient(-45deg, rgb(8 9 8 / 0.86) 0 10px, rgb(8 9 8 / 0.78) 10px 20px);
}

.cut span {
  position: absolute;
  top: 50%;
  left: calc(var(--inset) + (100% - var(--inset)) / 2);
  padding: 5px 10px;
  white-space: nowrap;
  transform: translate(-50%, -50%);
  border-radius: 6px;
  font-size: 12.5px;
  font-weight: 550;
  color: var(--screen-ink);
  background: rgb(255 255 255 / 0.08);
}

.divider {
  position: absolute;
  left: 0;
  z-index: 2;
  width: 0;
  pointer-events: none;
}

.divider.is-animated {
  transition: transform 300ms var(--ease);
}

.divider__line {
  position: absolute;
  inset: 0 auto 0 -0.5px;
  width: 1px;
  background: rgb(255 255 255 / 0.9);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.25);
}

.divider__grip {
  position: absolute;
  top: 50%;
  left: -15px;
  display: grid;
  place-items: center;
  width: 30px;
  height: 44px;
  margin-top: -22px;
  border-radius: 9px;
  color: #4b4c48;
  background: #e9e9e3;
  box-shadow: inset 0 1px 0 #fff, 0 2px 8px rgb(0 0 0 / 0.4);
  cursor: ew-resize;
  pointer-events: auto;
  touch-action: none;
  transition: transform 220ms var(--spring);
}

.divider__grip svg {
  width: 16px;
  height: 16px;
}

.divider__grip:hover {
  transform: scale(1.06);
}

.is-scrubbing .divider__grip,
.divider__grip:active {
  transform: scale(0.96);
}

.tag__dot {
  width: 6px;
  height: 6px;
  margin-right: 0;
  border-radius: 50%;
  background: var(--led);
  opacity: 0;
  transform: scale(0);
  transition: opacity 200ms, transform 200ms, margin 200ms;
}

.is-busy .tag__dot {
  margin-right: 7px;
  opacity: 1;
  transform: none;
  animation: pulse 700ms ease-in-out infinite alternate;
}

@keyframes pulse {
  to { opacity: 0.3; }
}

.screen-hint--warn::before {
  content: '';
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-right: 7px;
  border-radius: 50%;
  vertical-align: 1px;
  background: #f0b429;
}

/* Opening, or why it couldn't be */
.state {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 10px;
  padding: 24px;
  text-align: center;
  color: var(--screen-ink-2);
  font-size: 14px;
}

.state__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--led);
  animation: pulse 700ms ease-in-out infinite alternate;
}

.state__icon {
  width: 28px;
  height: 28px;
  color: #ff9a8f;
}

.state__title {
  font-size: 17px;
  font-weight: 600;
  color: var(--screen-ink);
}

.state__text {
  max-width: 30em;
  margin-bottom: 8px;
  line-height: 1.45;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 160ms var(--ease);
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
