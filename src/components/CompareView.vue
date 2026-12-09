<template>
  <section
    ref="viewport"
    class="viewer"
    :class="{
      'is-pannable': stage.canPan.value && !cropping,
      'is-panning': panning,
      'is-scrubbing': scrubbing,
      'is-busy': item?.status === 'working'
    }"
    :aria-label="t('compare.label')"
    @pointerdown="onPointerDown"
    @wheel="stage.onWheel"
    @dblclick="onDoubleClick"
  >
    <template v-if="item">
      <div class="stage" :style="stage.style.value">
        <div class="layer checker">
          <canvas v-show="cropping" ref="beforeCanvas" class="layer__media" :class="{ pixelated }" />
          <img
            v-if="!cropping && item.previewUrl"
            :src="item.previewUrl"
            class="layer__media"
            :class="{ pixelated }"
            alt=""
            draggable="false"
          />
        </div>

        <div v-if="showAfter" class="layer layer--after" :class="{ 'is-animated': splitAnimated }" :style="{ clipPath: `inset(0 0 0 ${afterInset}px)` }">
          <span v-if="!wholeRegion" class="veil" aria-hidden="true" />
          <div class="result" :class="{ checker: !wholeRegion }" :style="regionStyle">
            <canvas ref="liveCanvas" class="layer__media" :class="{ pixelated }" />
            <TransitionGroup name="settle">
              <img
                v-if="showResult && afterUrl"
                :key="afterUrl"
                :src="afterUrl"
                class="layer__media"
                :class="{ pixelated }"
                :alt="`${item.name} after conversion`"
                draggable="false"
              />
            </TransitionGroup>
          </div>
        </div>
      </div>

      <CropOverlay
        v-if="cropping && turned"
        :item="item"
        :turned="turned"
        :stage-style="stage.style.value"
        :stage-size="stage.size.value"
        @done="emit('crop-done')"
      />

      <div
        v-if="showAfter && !peeking"
        class="divider"
        :class="{ 'is-animated': splitAnimated }"
        :style="dividerStyle"
      >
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

      <template v-if="!cropping">
        <div class="glass tag tag--left" :style="{ opacity: leftTagOpacity }">
          <span class="tag__title">{{ t('compare.original') }}</span>
          <span class="tag__meta num">{{ sourceName }} · {{ formatBytes(item.size) }}<span v-if="item.width" class="tag__dim"> · {{ item.width }} × {{ item.height }}</span></span>
        </div>

        <div class="glass tag tag--right" :class="{ 'tag--error': item.status === 'error' }" :style="{ opacity: rightTagOpacity }">
          <span class="tag__title"><span class="tag__dot" aria-hidden="true" />{{ targetLabel }}</span>
          <span class="tag__meta num">
            <template v-if="item.status === 'error'">{{ item.error }}</template>
            <template v-else-if="item.result">
              {{ item.result.draft ? '≈ ' : '' }}{{ formatBytes(item.result.size) }}<span class="tag__dim"> · {{ item.result.width }} × {{ item.result.height }}</span>
            </template>
            <template v-else-if="item.status === 'working'">{{ t('compare.converting', { n: Math.round(item.progress * 100) }) }}</template>
            <template v-else>{{ t('compare.waiting') }}</template>
          </span>
          <button v-if="item.status === 'error'" class="tag__retry" type="button" @click="ws.retry(item.id)">{{ t('compare.retry') }}</button>
        </div>

        <div class="screen-bar screen-bar--bottom" @pointerdown.stop>
          <span v-if="hint" class="glass screen-hint">{{ hint }}</span>
          <div class="glass chips" role="radiogroup" :aria-label="t('compare.zoom')">
            <button v-tip="{ text: t('compare.fitTip'), keys: ['Z'] }" type="button" role="radio" class="chip" :aria-checked="stage.zoom.value === 'fit'" @click="stage.setZoom('fit')">{{ t('compare.fit') }}</button>
            <button v-tip="{ text: t('compare.actual'), keys: ['Z'], hint: t('compare.actualHint') }" type="button" role="radio" class="chip num" :aria-checked="stage.zoom.value === 'actual'" @click="stage.setZoom('actual')">100%</button>
            <span v-if="stage.zoom.value === 'custom'" class="chip chip--readout num" aria-live="polite">{{ stage.zoomPct.value }}%</span>
          </div>
        </div>
      </template>

      <Transition name="peek">
        <div v-if="peeking" class="peek-label">{{ t('compare.original') }}</div>
      </Transition>
    </template>
  </section>
</template>

<script setup lang="ts">
import { t } from '@/i18n'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
import CropOverlay from './compare/CropOverlay.vue'
import { useStage } from './compare/useStage'
import { useLivePaint } from './compare/useLivePaint'
import { useWorkspace } from '@/app/stores/workspace'
import { FORMAT_LABEL, buildConvertOpts, finalCrop, formatBytes, hasBox, lookKey, outputDimensions, rotatedSize, targetFormat } from '@/app/output'
import { isWhole, resultRegion } from '@/app/compare'
import { sourceLabel } from '@/app/edits'
import { onCommand } from '@/app/commands'
import { dragWith } from '@/app/pointer'
import { drawEdited, loadBitmap } from '@/app/render'

const props = defineProps<{ cropping: boolean }>()
const emit = defineEmits<{ (e: 'crop-done'): void }>()

const ws = useWorkspace()
const item = computed(() => ws.selected)

const viewport = ref<HTMLElement | null>(null)
const beforeCanvas = ref<HTMLCanvasElement | null>(null)
const liveCanvas = ref<HTMLCanvasElement | null>(null)
const panning = ref(false)
const scrubbing = ref(false)
const splitFrac = ref(0.5)
const splitAnimated = ref(false)
const peeking = ref(false)

/* Geometry */

/** The part of the picture that ends up in the file: the hand crop, plus filling a size. */
const shownCrop = computed(() => (item.value && !props.cropping ? finalCrop(item.value, ws.settings) : null))
const output = computed(() => (item.value ? outputDimensions(item.value, ws.settings) : null))

/** The picture turned and mirrored the way the result is: what the crop is drawn on. */
const turned = computed(() => (item.value?.width ? rotatedSize(item.value) : null))

/** What is drawn: the untouched original, or the turned picture while cropping. */
const frame = computed(() => {
  const it = item.value
  if (!it?.width || !it.height) return null
  return props.cropping ? turned.value : { width: it.width, height: it.height }
})

/** Where the result sits over the original; see `resultRegion`. */
const region = computed(() => {
  const it = item.value
  const kept = shownCrop.value ?? { x: 0, y: 0, width: 1, height: 1 }
  if (!it || !turned.value || !frame.value) return kept
  const stretched = hasBox(ws.settings) && ws.settings.fit === 'stretch' ? output.value : null
  return resultRegion(it.edits, kept, turned.value, frame.value, stretched)
})
const wholeRegion = computed(() => isWhole(region.value))
const regionStyle = computed(() => {
  const r = region.value
  return { left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.width * 100}%`, height: `${r.height * 100}%` }
})

/** The frame's size when the result is at 100%: one result pixel to one screen pixel. */
const actualFrame = computed(() => {
  const n = frame.value
  const out = output.value
  if (!n || !out) return null
  const k = out.width / (region.value.width * n.width)
  return { w: n.width * k, h: n.height * k }
})

const stage = useStage({ viewport, frame, actualFrame, fitOnly: computed(() => props.cropping) })
const pixelated = computed(() => stage.pixelated.value)

onMounted(() => {
  stage.observe()
  window.addEventListener('keydown', onPeekDown)
  window.addEventListener('keyup', onPeekUp)
  window.addEventListener('blur', onPeekUp)
})

onBeforeUnmount(() => {
  stage.disconnect()
  window.removeEventListener('keydown', onPeekDown)
  window.removeEventListener('keyup', onPeekUp)
  window.removeEventListener('blur', onPeekUp)
  if (splitTimer) clearTimeout(splitTimer)
})

onCommand((name) => {
  if (name === 'zoom' && !props.cropping) stage.toggleZoom()
})

watch(() => item.value?.id, () => stage.setZoom('fit'))
watch(() => props.cropping, (on) => { if (on) stage.setZoom('fit') })

/* While cropping, the original is drawn turned and mirrored, to crop on. */

let drawToken = 0
async function drawBefore() {
  const it = item.value
  if (!it?.previewUrl || !props.cropping) return
  const token = ++drawToken
  try {
    const bitmap = await loadBitmap(it.previewUrl)
    if (token !== drawToken || !beforeCanvas.value) return
    drawEdited(beforeCanvas.value, bitmap, { ...it.edits, crop: null }, { applyCrop: false })
  } catch (error) {
    console.error('[Shifteo] Could not draw preview', error)
  }
}

watch(
  () => [item.value?.id, item.value?.previewUrl, item.value?.edits.rotation, item.value?.edits.flipH, item.value?.edits.flipV, props.cropping],
  () => { void drawBefore() },
  { flush: 'post', immediate: true }
)

/* The result side */

const afterUrl = computed(() => item.value?.result?.displayUrl ?? null)
const currentLook = computed(() => (item.value?.width ? lookKey(buildConvertOpts(item.value, ws.settings)) : ''))

/**
 * The encoded file is shown when it was made with the edits on screen (only the quality may
 * differ while a new one is made). Otherwise the edits are drawn live, straight away, and the
 * file fades in over them when it is ready.
 */
const showResult = computed(() => {
  const r = item.value?.result
  return !!r && (!!afterUrl.value || !!r.frame) && r.look === currentLook.value
})
const showAfter = computed(() => !props.cropping && !!item.value?.previewUrl && (showResult.value || !!item.value.width))

useLivePaint({
  item,
  canvas: liveCanvas,
  showing: showAfter,
  look: currentLook,
  crop: shownCrop,
  output,
  stage: stage.size
})

/* Labels */

/* They step back when the split covers their side, so the picture stays readable. */
const leftTagOpacity = computed(() => (showAfter.value && splitFrac.value < 0.2 ? 0.35 : 1))
const rightTagOpacity = computed(() => (showAfter.value && splitFrac.value > 0.8 ? 0.35 : 1))

const sourceName = computed(() => (item.value ? sourceLabel(item.value, FORMAT_LABEL) : ''))

const targetLabel = computed(() => {
  if (!item.value) return ''
  const f = item.value.result?.format ?? targetFormat(item.value, ws.settings)
  return FORMAT_LABEL[f] ?? f
})

const hint = computed(() => {
  if (stage.canPan.value) return t('compare.hintPan')
  if (showAfter.value) return t('compare.hint')
  return ''
})

/* Split */

const splitX = computed(() => Math.round(splitFrac.value * stage.view.w))
const afterInset = computed(() => {
  const w = stage.size.value.w
  if (peeking.value) return w
  return Math.max(0, Math.min(w, splitX.value - stage.left.value))
})

const dividerStyle = computed(() => {
  const top = Math.max(8, stage.top.value - 14)
  const bottom = Math.min(stage.view.h - 8, stage.top.value + stage.size.value.h + 14)
  return {
    transform: `translateX(${splitX.value}px)`,
    top: `${top}px`,
    height: `${Math.max(0, bottom - top)}px`
  }
})

function setSplitFromX(clientX: number) {
  const rect = viewport.value!.getBoundingClientRect()
  splitFrac.value = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
}

/** Matches the divider's CSS transition. */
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
}

/* Holding space shows the whole original; letting go brings the result back. */

function onPeekDown(event: KeyboardEvent) {
  if (event.code !== 'Space' || event.repeat || !showAfter.value) return
  const target = event.target instanceof Element ? event.target : null
  if (target?.closest('input, textarea, select, button, [role="slider"], [role="option"], [contenteditable="true"]')) return
  event.preventDefault()
  peeking.value = true
}

function onPeekUp(event?: Event) {
  if (event instanceof KeyboardEvent && event.code !== 'Space') return
  peeking.value = false
}

/* Pointer on the picture: pan when zoomed in, otherwise press to move the split and drag to scrub. */

function onPointerDown(event: PointerEvent) {
  if (props.cropping || event.button !== 0) return
  if ((event.target as HTMLElement).closest('.screen-bar, .divider, .tag')) return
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

  // On touch, a drag on the picture scrolls the page; the grip handles comparing.
  if (!showAfter.value || event.pointerType === 'touch') return
  const rect = el.getBoundingClientRect()
  animateSplitTo(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)))
  scrubbing.value = true
  dragWith(el, event.pointerId, (e) => {
    splitAnimated.value = false
    setSplitFromX(e.clientX)
  }, () => { scrubbing.value = false })
}

function onDoubleClick(event: MouseEvent) {
  if (props.cropping || (event.target as HTMLElement).closest('.screen-bar, .divider, .tag')) return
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
  will-change: transform;
}

.layer {
  position: absolute;
  inset: 0;
}

.layer--after.is-animated {
  transition: clip-path 300ms var(--ease);
}

/* Outside the part that was kept, the result side dims the original. */
.veil {
  position: absolute;
  inset: 0;
  background: rgb(8 9 8 / 0.78);
}

.result {
  position: absolute;
}

.result.checker {
  box-shadow: 0 0 0 1px rgb(255 255 255 / 0.55);
}

.layer__media {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  pointer-events: none;
}

.pixelated {
  image-rendering: pixelated;
}

/* A fresh result fades in over the last one instead of popping. */
.settle-enter-active {
  transition: opacity 280ms var(--ease);
}

.settle-leave-active {
  display: none;
}

.settle-enter-from {
  opacity: 0;
}

/* A checkerboard behind transparent pixels. */
.checker {
  background-color: #1d1e1d;
  background-image: conic-gradient(#262726 25%, transparent 0 50%, #262726 0 75%, transparent 0);
  background-size: 16px 16px;
}

/* Split divider */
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

.tag--error .tag__meta {
  color: #ff9a8f;
}

.tag__retry {
  margin-top: 6px;
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 12.5px;
  color: var(--screen-ink);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.25);
}

.peek-label {
  position: absolute;
  top: 16px;
  left: 50%;
  z-index: 3;
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 12.5px;
  font-weight: 550;
  color: #161716;
  background: #e9e9e3;
  transform: translateX(-50%);
}

.peek-enter-active,
.peek-leave-active {
  transition: opacity 120ms, transform 200ms var(--spring);
}

.peek-enter-from,
.peek-leave-to {
  opacity: 0;
  transform: translate(-50%, -4px);
}

</style>
