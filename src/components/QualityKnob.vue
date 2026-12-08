<template>
  <section aria-labelledby="quality-title">
    <header class="group__head">
      <h2 id="quality-title" class="group__title">Quality</h2>
      <div v-if="!formatLossless" class="modes" role="radiogroup" aria-label="How to set quality">
        <button
          v-for="m in modes"
          :key="m.id"
          v-tip="m.hint"
          type="button"
          role="radio"
          class="mode"
          :aria-checked="mode === m.id"
          @click="ws.updateSettings({ qualityMode: m.id })"
        >{{ m.label }}</button>
      </div>
    </header>

    <div v-if="mode === 'size' && !formatLossless" class="target">
      <label class="target__field">
        <span class="target__lead">Under</span>
        <input
          class="num"
          type="number"
          inputmode="numeric"
          min="1"
          :value="ws.settings.targetKB"
          aria-label="File size to stay under, in kilobytes"
          @change="onTarget"
          @keydown="onTargetKey"
          @focus="($event.target as HTMLInputElement).select()"
        />
        <span class="target__unit">KB</span>
      </label>
      <div class="target__keys" role="radiogroup" aria-label="Common file sizes">
        <button
          v-for="kb in TARGETS"
          :key="kb"
          type="button"
          role="radio"
          class="key target__key num"
          :aria-checked="ws.settings.targetKB === kb"
          @click="ws.updateSettings({ targetKB: kb })"
        >{{ kb >= 1000 ? `${kb / 1000} MB` : `${kb} KB` }}</button>
      </div>
      <p class="says">{{ targetNote }}</p>
    </div>

    <div v-else class="dial" :class="{ 'dial--off': disabled }">
      <div
        ref="area"
        class="knob-area"
        :class="{ 'is-turning': turning }"
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
        @wheel="onWheel"
      >
        <svg class="ticks" viewBox="0 0 116 116" aria-hidden="true">
          <line
            v-for="t in ticks"
            :key="t.i"
            :x1="t.x1"
            :y1="t.y1"
            :x2="t.x2"
            :y2="t.y2"
            class="tick"
            :class="{ 'tick--major': t.major, 'tick--on': !disabled && t.i <= lit }"
          />
        </svg>
        <span class="end end--lo" aria-hidden="true">Smaller</span>
        <span class="end end--hi" aria-hidden="true">Sharper</span>
        <div
          ref="knob"
          v-tip="disabled || turning ? null : { text: 'Quality', keys: ['[', ']'], hint: 'Drag the knob or click a mark. Shift for fine steps.' }"
          class="knob"
          role="slider"
          :tabindex="disabled ? -1 : 0"
          aria-labelledby="quality-title"
          aria-valuemin="1"
          aria-valuemax="100"
          :aria-valuenow="value"
          :aria-valuetext="`${value}. ${describeQuality(value)}`"
          :aria-disabled="disabled"
          @keydown="onKey"
        >
          <span class="knob__face" :class="{ 'is-live': turning }" :style="{ transform: `rotate(${angle}deg)` }" />
        </div>
      </div>

      <div class="readout">
        <div class="value" :aria-hidden="true">
          <template v-if="disabled">—</template>
          <span v-for="(d, i) in digits" v-else :key="`${digits.length}-${i}`" class="drum">
            <span class="drum__strip" :style="{ transform: `translateY(${-d * 10}%)` }">
              <span v-for="n in 10" :key="n">{{ n - 1 }}</span>
            </span>
          </span>
        </div>
        <p class="says">{{ disabled ? losslessNote : describeQuality(value) }}</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useWorkspace } from '@/app/stores/workspace'
import { MAX_SIZE_Q } from '@/workers/sizeSearch'
import { FORMAT_LABEL, LOSSLESS_CAPABLE, describeQuality, formatBytes, isLossless, targetFormat } from '@/app/output'

const SWEEP = 135
const ws = useWorkspace()
const area = ref<HTMLElement | null>(null)
const knob = ref<HTMLElement | null>(null)
const turning = ref(false)
const live = ref<number | null>(null)

const value = computed(() => live.value ?? ws.settings.quality)
const angle = computed(() => toAngle(value.value))
const lit = computed(() => Math.floor(((value.value - 1) / 99) * 20 + 1e-6))
const digits = computed(() => String(value.value).split('').map(Number))

/** The output format is lossless by nature (PNG, TIFF…): there is nothing to set. */
const formatLossless = computed(() => {
  const f = ws.settings.format
  if (f === 'original') {
    return ws.items.length > 0 && ws.items.every(i => isLossless(targetFormat(i, ws.settings)))
  }
  return isLossless(f)
})

const canLossless = computed(() => {
  const f = ws.settings.format
  return f !== 'original' && LOSSLESS_CAPABLE.has(f)
})

const modes = computed(() => [
  { id: 'quality' as const, label: 'Level', hint: 'Choose how much detail to keep' },
  { id: 'size' as const, label: 'File size', hint: 'Choose a size to stay under; the quality is found for each image' },
  ...(canLossless.value ? [{ id: 'lossless' as const, label: 'Lossless', hint: 'Keep every pixel exactly' }] : [])
])

const mode = computed(() => {
  const m = ws.settings.qualityMode
  return m === 'lossless' && !canLossless.value ? 'quality' : m
})

const disabled = computed(() => formatLossless.value || mode.value === 'lossless')

const losslessNote = computed(() => {
  if (mode.value === 'lossless') return 'Every pixel is kept exactly. Files are larger.'
  const f = ws.settings.format
  const name = f === 'original' ? 'These formats keep' : `${FORMAT_LABEL[f]} keeps`
  return `${name} every pixel, so there’s nothing to set.`
})

const TARGETS = [100, 250, 500, 1000]

/* Always one short line: a note that wraps would push everything below it around. */
const targetNote = computed(() => {
  const it = ws.selected
  const r = it?.result
  if (!it || !r || r.quality === null) return 'Each image gets the best quality that fits.'
  const size = `${r.draft ? '≈ ' : ''}${formatBytes(r.size)}`
  if (r.size > ws.settings.targetKB * 1000) return `Can’t fit: ${size} at the lowest quality.`
  if (r.quality >= MAX_SIZE_Q) return `Fits easily: ${size} at the best quality.`
  return `Quality ${r.quality} fits it in ${size}.`
})

/* Arrow keys step by 10 KB, or 100 with Shift; Enter sets it. */
function onTargetKey(event: KeyboardEvent) {
  const input = event.target as HTMLInputElement
  if (event.key === 'Enter') {
    input.blur()
    return
  }
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
  event.preventDefault()
  const step = (event.shiftKey ? 100 : 10) * (event.key === 'ArrowUp' ? 1 : -1)
  const base = Math.round(Number(input.value)) || ws.settings.targetKB
  const next = Math.max(1, Math.min(100_000, base + step))
  input.value = String(next)
  ws.updateSettings({ targetKB: next })
}

function onTarget(event: Event) {
  const input = event.target as HTMLInputElement
  const value = Math.round(Number(input.value))
  if (Number.isFinite(value) && value > 0) ws.updateSettings({ targetKB: Math.min(value, 100_000) })
  input.value = String(ws.settings.targetKB)
}

const ticks = Array.from({ length: 21 }, (_, i) => {
  const a = ((-SWEEP + (i / 20) * SWEEP * 2) * Math.PI) / 180
  const major = i % 5 === 0
  const r1 = major ? 49 : 51.5
  const r2 = 55
  return {
    i,
    major,
    x1: (58 + Math.sin(a) * r1).toFixed(2),
    y1: (58 - Math.cos(a) * r1).toFixed(2),
    x2: (58 + Math.sin(a) * r2).toFixed(2),
    y2: (58 - Math.cos(a) * r2).toFixed(2)
  }
})

function clamp(q: number) {
  return Math.max(1, Math.min(100, Math.round(q)))
}

function toAngle(q: number) {
  return -SWEEP + ((q - 1) / 99) * SWEEP * 2
}

function fromAngle(a: number) {
  return clamp(1 + ((a + SWEEP) / (SWEEP * 2)) * 99)
}

function set(q: number) {
  const next = clamp(q)
  if (next === value.value) return
  if (turning.value) live.value = next
  ws.updateSettings({ quality: next })
}

/*
 * Two ways to turn it:
 * - grab the cap and drag: up or right raises it, a point per two pixels (Shift for finer);
 * - press on the marks around it: it jumps there and follows the pointer around the dial.
 */
type Drag =
  | { mode: 'linear'; x: number; y: number; q: number }
  | { mode: 'around'; cx: number; cy: number; pin: -1 | 0 | 1 }

let drag: Drag | null = null

function pointerAngle(cx: number, cy: number, event: PointerEvent) {
  return (Math.atan2(event.clientX - cx, cy - event.clientY) * 180) / Math.PI
}

function onDown(event: PointerEvent) {
  if (disabled.value || event.button !== 0 || !area.value || !knob.value) return
  event.preventDefault()
  const cap = knob.value.getBoundingClientRect()
  const cx = cap.left + cap.width / 2
  const cy = cap.top + cap.height / 2
  const dist = Math.hypot(event.clientX - cx, event.clientY - cy)

  try {
    area.value.setPointerCapture(event.pointerId)
  } catch {
    /* The pointer is already gone; the drag still works while it stays over the dial. */
  }
  knob.value.focus({ preventScroll: true })
  turning.value = true
  live.value = value.value

  if (dist <= cap.width / 2) {
    drag = { mode: 'linear', x: event.clientX, y: event.clientY, q: value.value }
    return
  }
  drag = { mode: 'around', cx, cy, pin: 0 }
  follow(pointerAngle(cx, cy, event))
}

function onMove(event: PointerEvent) {
  if (!turning.value || !drag) return
  if (drag.mode === 'linear') {
    const rate = event.shiftKey ? 0.12 : 0.5
    const travel = (event.clientX - drag.x) - (event.clientY - drag.y)
    set(drag.q + travel * rate)
    return
  }
  if (Math.hypot(event.clientX - drag.cx, event.clientY - drag.cy) < 10) return
  follow(pointerAngle(drag.cx, drag.cy, event))
}

/*
 * The value sits under the pointer. Running off an end into the gap at the bottom pins it
 * there, and it stays pinned until the pointer comes back near that same end, so it never
 * flips from 100 to 1 or back.
 */
function follow(a: number) {
  if (drag?.mode !== 'around') return
  if (drag.pin) {
    const back = drag.pin > 0 ? a > 0 && a >= SWEEP - 30 : a < 0 && a <= -SWEEP + 30
    if (!back) return set(drag.pin > 0 ? 100 : 1)
    drag.pin = 0
  }
  if (Math.abs(a) > SWEEP) {
    drag.pin = a > 0 ? 1 : -1
    return set(drag.pin > 0 ? 100 : 1)
  }
  set(fromAngle(a))
}

function onUp() {
  if (!turning.value) return
  turning.value = false
  drag = null
  live.value = null
}

/* Wheels click one point per notch; trackpads move one point per short swipe. */
let wheelRest = 0
function onWheel(event: WheelEvent) {
  if (disabled.value) return
  event.preventDefault()
  const d = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? -event.deltaY : event.deltaX
  const step = event.shiftKey ? 5 : 1
  if (event.deltaMode !== 0 || Math.abs(d) >= 40) {
    set(value.value + Math.sign(d) * step)
    return
  }
  wheelRest += d
  const n = Math.trunc(wheelRest / 12)
  if (!n) return
  wheelRest -= n * 12
  set(value.value + n * step)
}

function onKey(event: KeyboardEvent) {
  if (disabled.value) return
  const big = event.shiftKey ? 10 : 1
  const steps: Record<string, number> = { ArrowUp: big, ArrowRight: big, ArrowDown: -big, ArrowLeft: -big, PageUp: 10, PageDown: -10 }
  if (event.key === 'Home') set(1)
  else if (event.key === 'End') set(100)
  else if (event.key in steps) set(value.value + steps[event.key]!)
  else return
  event.preventDefault()
}
</script>

<style scoped>
.modes {
  display: flex;
  gap: 2px;
  margin: -5px 0;
  padding: 2px;
  border-radius: 8px;
  background: var(--body-lo);
  box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.14);
}

.mode {
  height: 24px;
  padding: 0 9px;
  border-radius: 6px;
  font-size: 12.5px;
  color: var(--ink-2);
  transition: background-color 150ms, color 150ms, box-shadow 150ms;
}

.mode:hover {
  color: var(--ink);
}

.mode[aria-checked='true'] {
  color: var(--ink);
  font-weight: 550;
  background: var(--body-hi);
  box-shadow: inset 0 1px 0 var(--hl), 0 1px 2px var(--shadow);
}

.target {
  display: grid;
  align-content: center;
  gap: 8px;
  min-height: 116px;
}

/* One wide readout: the number is the thing you set, so it gets the room. */
.target__field {
  position: relative;
  display: flex;
  align-items: center;
  height: 44px;
  padding: 0 12px;
  border-radius: 10px;
  background: var(--body-lo);
  box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.14);
  cursor: text;
}

.target__field:focus-within {
  outline: 2px solid var(--ink);
  outline-offset: 1px;
}

.target__field input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0 6px 0 0;
  border: 0;
  background: none;
  outline: none;
  font-size: 22px;
  font-weight: 550;
  font-stretch: 85%;
  letter-spacing: -0.01em;
  text-align: right;
  -moz-appearance: textfield;
}

.target__field input::-webkit-outer-spin-button,
.target__field input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.target__lead,
.target__unit {
  flex: none;
  font-size: 13px;
  color: var(--ink-3);
}

.target__unit {
  font-weight: 550;
}

.target__keys {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}

.target__key {
  justify-content: center;
  height: 30px;
  font-size: 12.5px;
}

.target__key[aria-checked='false'] {
  color: var(--ink-2);
}

.target .says {
  margin-top: 0;
  max-width: none;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.dial {
  --size: 116px;
  display: grid;
  grid-template-columns: var(--size) minmax(0, 1fr);
  gap: 20px;
  align-items: center;
}

.knob-area {
  position: relative;
  width: var(--size);
  height: var(--size);
  cursor: pointer;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.ticks {
  position: absolute;
  inset: 0;
  overflow: visible;
}

.tick {
  stroke: var(--line-strong);
  stroke-width: 1.25;
  stroke-linecap: round;
  transition: stroke 150ms;
}

.tick--major {
  stroke-width: 1.75;
}

.tick--on {
  stroke: var(--ink);
}

.end {
  position: absolute;
  bottom: -6px;
  font-size: 11px;
  color: var(--ink-3);
  pointer-events: none;
}

.end--lo {
  left: 0;
}

.end--hi {
  right: -2px;
}

/* The cap stays put and keeps its light from above; only its face turns. */
.knob {
  position: absolute;
  inset: 21%;
  border-radius: 50%;
  background: linear-gradient(180deg, color-mix(in srgb, var(--cap) 92%, #fff), var(--cap) 60%);
  box-shadow:
    inset 0 1px 0 var(--hl),
    0 0 0 0.5px var(--cap-seam),
    0 1px 1.5px rgb(0 0 0 / 0.16),
    0 6px 14px -6px var(--shadow);
  cursor: grab;
  transition: background-color 150ms, box-shadow 150ms;
}

.knob-area:hover .knob {
  background-color: var(--cap-hover);
}

.is-turning .knob {
  cursor: grabbing;
}

.knob__face {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  transition: transform 180ms var(--ease);
}

.knob__face.is-live {
  transition: transform 50ms linear;
}

/* Knurling: fine ridges around the rim, stopping short of the top face. */
.knob__face::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: repeating-conic-gradient(var(--knurl) 0 1.5deg, transparent 1.5deg 6deg);
  -webkit-mask: radial-gradient(circle, transparent 66%, #000 68%);
  mask: radial-gradient(circle, transparent 66%, #000 68%);
}

/* The pointer, cut into the face. */
.knob__face::after {
  content: '';
  position: absolute;
  top: 9%;
  left: 50%;
  width: 3px;
  height: 26%;
  margin-left: -1.5px;
  border-radius: 2px;
  background: var(--ink);
}

.knob:focus-visible {
  outline-offset: 4px;
}

.dial--off .knob-area {
  cursor: not-allowed;
}

.dial--off .knob {
  cursor: not-allowed;
  opacity: 0.55;
}

.dial--off .knob__face::after {
  background: var(--ink-3);
}

.value {
  display: flex;
  height: 40px;
  overflow: hidden;
  font-size: 40px;
  font-weight: 500;
  font-stretch: 80%;
  letter-spacing: -0.02em;
  line-height: 40px;
}

.dial--off .value {
  color: var(--ink-3);
}

.drum {
  display: block;
  height: 40px;
  overflow: hidden;
}

.drum__strip {
  display: block;
  transition: transform 300ms var(--spring);
}

.drum__strip span {
  display: block;
  height: 40px;
}

.says {
  max-width: 16em;
  margin-top: 8px;
  font-size: 13px;
  color: var(--ink-2);
}

@media (min-width: 901px) and (max-height: 940px) {
  .dial {
    --size: 96px;
  }

  .target {
    min-height: 96px;
    gap: 6px;
  }

  .target__field {
    height: 38px;
  }

  .target__field input {
    font-size: 20px;
  }
}

@media (min-width: 901px) and (max-height: 760px) {
  .dial {
    --size: 90px;
  }

  .target {
    min-height: 90px;
    gap: 5px;
  }

  .target__field {
    height: 34px;
  }

  .target__field input {
    font-size: 19px;
  }

  .target__key {
    height: 26px;
  }
}
</style>
