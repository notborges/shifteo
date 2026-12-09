<template>
  <!-- Laid over the stage, the same size and place, so the crop is drawn in picture fractions. -->
  <div class="frame" :style="stageStyle">
    <div class="crop" :style="cropStyle" @pointerdown.stop="start($event, 'move')">
      <span class="crop__grid" aria-hidden="true" />
      <button
        v-for="corner in CORNERS"
        :key="corner"
        type="button"
        class="crop__handle"
        :class="`crop__handle--${corner}`"
        :aria-label="t(`crop.corner.${corner}` as MessageKey)"
        @pointerdown.stop="start($event, corner)"
      />
    </div>
  </div>

  <div class="screen-bar screen-bar--top" @pointerdown.stop>
    <div class="glass sizes">
      <template v-for="(side, i) in SIDES" :key="side">
        <span v-if="i" class="sizes__x" aria-hidden="true">×</span>
        <label class="size">
          <span>{{ side === 'width' ? t('size.w') : t('size.h') }}</span>
          <input
            class="num"
            type="number"
            inputmode="numeric"
            min="1"
            :max="turned[side]"
            :value="px[side]"
            :aria-label="side === 'width' ? t('crop.width') : t('crop.height')"
            @change="onSide(side, $event)"
            @keydown.enter="($event.target as HTMLInputElement).blur()"
          />
        </label>
      </template>
      <span class="sizes__unit">px</span>
    </div>
    <div class="glass chips" role="radiogroup" :aria-label="t('crop.shape')">
      <button
        v-for="aspect in CROP_ASPECTS"
        :key="aspect"
        v-tip="aspect === 'free' ? t('crop.freeTip') : aspect === 'original' ? t('crop.originalTip') : t('crop.ratioTip', { ratio: aspect })"
        type="button"
        role="radio"
        class="chip"
        :aria-checked="shape === aspect"
        @click="setShape(aspect)"
      >{{ aspect === 'free' ? t('crop.free') : aspect === 'original' ? t('size.original') : aspect }}</button>
    </div>
  </div>

  <div class="screen-bar screen-bar--bottom" @pointerdown.stop>
    <span class="glass screen-hint">{{ t('crop.hint') }}</span>
    <div class="glass chips">
      <button class="chip" type="button" @click="emit('done')">{{ t('crop.cancel') }}</button>
      <button v-if="item.edits.crop" class="chip" type="button" @click="remove">{{ t('crop.remove') }}</button>
      <button class="chip chip--solid" type="button" @click="apply">{{ t('result.crop') }}</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { t, type MessageKey } from '@/i18n'
import { computed, reactive, ref } from 'vue'
import { useWorkspace } from '@/app/stores/workspace'
import { CROP_ASPECTS } from '@/app/output'
import { dragWith } from '@/app/pointer'
import type { CropFraction, WorkItem } from '@/app/types'

const props = defineProps<{
  item: WorkItem
  /** The picture turned and mirrored the way the result is: what the crop is drawn on. */
  turned: { width: number; height: number }
  stageStyle: Record<string, string>
  stageSize: { w: number; h: number }
}>()
const emit = defineEmits<{ (e: 'done'): void }>()

const ws = useWorkspace()
const CORNERS = ['nw', 'ne', 'sw', 'se'] as const
const SIDES = ['width', 'height'] as const
type Corner = typeof CORNERS[number]
/** The smallest crop, as a fraction of each side, so the handles never overlap. */
const MIN_SIDE = 0.03

const draft = reactive<CropFraction>({ ...(props.item.edits.crop ?? { x: 0.05, y: 0.05, width: 0.9, height: 0.9 }) })
const shape = ref<string>(props.item.edits.cropAspect || 'free')
if (!props.item.edits.crop && shape.value !== 'free') setShape(shape.value)

const cropStyle = computed(() => ({
  left: `${draft.x * 100}%`,
  top: `${draft.y * 100}%`,
  width: `${draft.width * 100}%`,
  height: `${draft.height * 100}%`
}))

const px = computed(() => ({
  width: Math.round(draft.width * props.turned.width),
  height: Math.round(draft.height * props.turned.height)
}))

/** Width over height for a shape, or null for any shape. */
function ratioOf(aspect: string): number | null {
  if (aspect === 'free') return null
  if (aspect === 'original') return props.turned.width / props.turned.height
  const [a, b] = aspect.split(':').map(Number)
  return a && b ? a / b : null
}

/** Set the crop's size in pixels, kept centred where it is. */
function resizeTo(wPx: number, hPx: number) {
  const n = props.turned
  const cx = draft.x + draft.width / 2
  const cy = draft.y + draft.height / 2
  const w = Math.max(1 / n.width, wPx / n.width)
  const h = Math.max(1 / n.height, hPx / n.height)
  draft.width = w
  draft.height = h
  draft.x = Math.max(0, Math.min(1 - w, cx - w / 2))
  draft.y = Math.max(0, Math.min(1 - h, cy - h / 2))
}

/** The largest crop of this shape, centred on the current one. */
function setShape(aspect: string) {
  shape.value = aspect
  const ratio = ratioOf(aspect)
  if (!ratio) return
  const n = props.turned
  const wPx = Math.min(n.width, n.height * ratio)
  resizeTo(wPx, wPx / ratio)
}

/** Typing a side sets it in pixels. With a shape chosen, the other side follows. */
function onSide(side: 'width' | 'height', event: Event) {
  const input = event.target as HTMLInputElement
  const n = props.turned
  const value = Math.round(Number(input.value))
  if (!Number.isFinite(value) || value < 1) {
    input.value = String(px.value[side])
    return
  }
  const ratio = ratioOf(shape.value)
  let wPx = side === 'width' ? Math.min(value, n.width) : px.value.width
  let hPx = side === 'height' ? Math.min(value, n.height) : px.value.height
  if (ratio) {
    if (side === 'width') hPx = wPx / ratio
    else wPx = hPx * ratio
    if (wPx > n.width) { wPx = n.width; hPx = wPx / ratio }
    if (hPx > n.height) { hPx = n.height; wPx = hPx * ratio }
  }
  resizeTo(wPx, hPx)
  input.value = String(px.value[side])
}

/** Drag the whole crop, or one corner with the opposite corner held still. */
function start(event: PointerEvent, mode: 'move' | Corner) {
  const from = { x: event.clientX, y: event.clientY, crop: { ...draft } }
  const { w: sw, h: sh } = props.stageSize
  const n = props.turned
  const ratio = ratioOf(shape.value)

  dragWith(event.currentTarget as HTMLElement, event.pointerId, (e) => {
    const dx = (e.clientX - from.x) / sw
    const dy = (e.clientY - from.y) / sh
    const c = from.crop
    if (mode === 'move') {
      draft.x = Math.max(0, Math.min(1 - c.width, c.x + dx))
      draft.y = Math.max(0, Math.min(1 - c.height, c.y + dy))
      return
    }
    const west = mode === 'nw' || mode === 'sw'
    const north = mode === 'nw' || mode === 'ne'
    const fixedX = west ? c.x + c.width : c.x
    const fixedY = north ? c.y + c.height : c.y
    const x2 = Math.max(0, Math.min(1, (west ? c.x : c.x + c.width) + dx))
    const y2 = Math.max(0, Math.min(1, (north ? c.y : c.y + c.height) + dy))
    let w = Math.max(MIN_SIDE, Math.abs(x2 - fixedX))
    let h = Math.max(MIN_SIDE, Math.abs(y2 - fixedY))
    const maxW = west ? fixedX : 1 - fixedX
    const maxH = north ? fixedY : 1 - fixedY
    if (ratio) {
      // Keep the shape in pixels: w * n.width / (h * n.height) === ratio.
      const hFromW = (w * n.width) / ratio / n.height
      if (hFromW <= h) h = hFromW
      else w = (h * n.height * ratio) / n.width
      if (w > maxW) { w = maxW; h = (w * n.width) / ratio / n.height }
      if (h > maxH) { h = maxH; w = (h * n.height * ratio) / n.width }
    } else {
      w = Math.min(w, maxW)
      h = Math.min(h, maxH)
    }
    draft.x = west ? fixedX - w : fixedX
    draft.y = north ? fixedY - h : fixedY
    draft.width = w
    draft.height = h
  })
}

function apply() {
  const whole = draft.x <= 0.001 && draft.y <= 0.001 && draft.width >= 0.999 && draft.height >= 0.999
  ws.updateEdits(props.item.id, { crop: whole ? null : { ...draft }, cropAspect: shape.value })
  emit('done')
}

function remove() {
  ws.updateEdits(props.item.id, { crop: null, cropAspect: 'free' })
  emit('done')
}
</script>

<style scoped>
.frame {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 2;
}

.crop {
  position: absolute;
  outline: 1px solid rgb(255 255 255 / 0.95);
  box-shadow: 0 0 0 9999px rgb(0 0 0 / 0.6);
  cursor: move;
  touch-action: none;
}

/* Thirds, to line things up by. */
.crop__grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.crop__grid::before,
.crop__grid::after {
  content: '';
  position: absolute;
  inset: 0;
  border: 0 solid rgb(255 255 255 / 0.35);
}

.crop__grid::before {
  right: 33.333%;
  left: 33.333%;
  border-right-width: 1px;
  border-left-width: 1px;
}

.crop__grid::after {
  top: 33.333%;
  bottom: 33.333%;
  border-top-width: 1px;
  border-bottom-width: 1px;
}

/* A large touch target around a small corner mark. */
.crop__handle {
  position: absolute;
  width: 28px;
  height: 28px;
  touch-action: none;
}

.crop__handle::before {
  content: '';
  position: absolute;
  width: 16px;
  height: 16px;
  border: 0 solid #fff;
}

.crop__handle--nw { top: -14px; left: -14px; cursor: nwse-resize; }
.crop__handle--ne { top: -14px; right: -14px; cursor: nesw-resize; }
.crop__handle--sw { bottom: -14px; left: -14px; cursor: nesw-resize; }
.crop__handle--se { right: -14px; bottom: -14px; cursor: nwse-resize; }

.crop__handle--nw::before { top: 11px; left: 11px; border-top-width: 3px; border-left-width: 3px; }
.crop__handle--ne::before { top: 11px; right: 11px; border-top-width: 3px; border-right-width: 3px; }
.crop__handle--sw::before { bottom: 11px; left: 11px; border-bottom-width: 3px; border-left-width: 3px; }
.crop__handle--se::before { right: 11px; bottom: 11px; border-right-width: 3px; border-bottom-width: 3px; }

.sizes {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px 3px 3px;
  font-size: 12.5px;
  color: var(--screen-ink-2);
}

.size {
  position: relative;
  display: flex;
  align-items: center;
}

.size span {
  position: absolute;
  left: 8px;
  font-size: 11.5px;
  font-weight: 550;
  color: rgb(255 255 255 / 0.45);
  pointer-events: none;
}

.size input {
  width: 74px;
  height: 28px;
  padding: 0 8px 0 24px;
  border: 0;
  border-radius: 6px;
  font: inherit;
  font-weight: 550;
  color: var(--screen-ink);
  text-align: right;
  background: rgb(255 255 255 / 0.08);
  outline: none;
  -moz-appearance: textfield;
  appearance: textfield;
}

.size input::-webkit-inner-spin-button,
.size input::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.size input:focus-visible {
  box-shadow: 0 0 0 1.5px rgb(255 255 255 / 0.7);
}

.sizes__x,
.sizes__unit {
  color: rgb(255 255 255 / 0.45);
}

@media (max-width: 900px) {
  .screen-bar--top {
    flex-direction: column;
    align-items: stretch;
  }

  .chips {
    overflow-x: auto;
  }
}
</style>
