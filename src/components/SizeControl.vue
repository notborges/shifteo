<template>
  <section aria-labelledby="size-title">
    <header class="group__head">
      <h2 id="size-title" class="group__title">Size</h2>
      <span class="group__aside num">{{ dimsLabel }}</span>
    </header>

    <div class="switch" role="radiogroup" aria-labelledby="size-title" :style="{ '--i': modeIndex }">
      <span class="switch__thumb" aria-hidden="true" />
      <button
        v-for="m in MODES"
        :key="m.id"
        v-tip="{ text: m.label, hint: m.hint }"
        type="button"
        role="radio"
        :aria-checked="s.resizeMode === m.id"
        @click="ws.updateSettings({ resizeMode: m.id })"
      >{{ m.label }}</button>
    </div>

    <div class="detail">
      <Transition name="detail" mode="out-in">
        <p v-if="s.resizeMode === 'none'" key="none" class="detail__note">Every pixel is kept. Only the file gets smaller.</p>

        <div v-else-if="s.resizeMode === 'scale'" key="scale" class="row">
          <div class="presets" role="radiogroup" aria-label="Scale">
            <button
              v-for="p in SCALE_PRESETS"
              :key="p"
              type="button"
              role="radio"
              class="key preset num"
              :aria-checked="s.scale === p"
              @click="ws.updateSettings({ scale: p })"
            >{{ p }}%</button>
          </div>
          <label class="field-wrap">
            <input
              class="field num"
              type="number"
              inputmode="numeric"
              min="1"
              max="100"
              :value="s.scale"
              aria-label="Scale in percent"
              @change="onScale"
              @keydown.enter="($event.target as HTMLInputElement).blur()"
            />
            <span class="field-wrap__unit">%</span>
          </label>
        </div>

        <div v-else key="size" class="box">
          <div class="row">
            <label class="field-wrap field-wrap--side">
              <span class="field-wrap__lead">W</span>
              <input
                class="field num"
                type="number"
                inputmode="numeric"
                min="1"
                max="20000"
                placeholder="Auto"
                :value="s.width ?? ''"
                aria-label="Width in pixels"
                @change="onSide('width', $event)"
                @keydown.enter="($event.target as HTMLInputElement).blur()"
              />
              <span class="field-wrap__unit">px</span>
            </label>
            <button
              v-tip="'Swap width and height'"
              class="tool swap"
              type="button"
              aria-label="Swap width and height"
              @click="swap"
            ><Icon name="swap" /></button>
            <label class="field-wrap field-wrap--side">
              <span class="field-wrap__lead">H</span>
              <input
                class="field num"
                type="number"
                inputmode="numeric"
                min="1"
                max="20000"
                placeholder="Auto"
                :value="s.height ?? ''"
                aria-label="Height in pixels"
                @change="onSide('height', $event)"
                @keydown.enter="($event.target as HTMLInputElement).blur()"
              />
              <span class="field-wrap__unit">px</span>
            </label>
          </div>

          <div class="fits" :class="{ 'is-off': !box }">
            <div
              class="switch switch--fit"
              role="radiogroup"
              aria-label="How the picture meets the size"
              :style="{ '--i': fitIndex }"
            >
              <span v-if="box" class="switch__thumb" aria-hidden="true" />
              <button
                v-for="f in FITS"
                :key="f.id"
                v-tip="box ? { text: f.label, hint: f.hint } : { text: f.label, hint: 'Set both width and height to choose.' }"
                type="button"
                role="radio"
                class="fit"
                :aria-checked="box && s.fit === f.id"
                :disabled="!box"
                @click="ws.updateSettings({ fit: f.id })"
              >
                <svg viewBox="0 0 22 14" aria-hidden="true">
                  <template v-if="f.id === 'inside'">
                    <rect class="fit__box" x="5.5" y="0.75" width="11" height="12.5" rx="1.5" />
                    <rect class="fit__pic" x="5.5" y="3.5" width="11" height="7" rx="1" />
                  </template>
                  <template v-else-if="f.id === 'cover'">
                    <rect class="fit__spill" x="0.5" y="0.75" width="21" height="12.5" rx="1.5" />
                    <rect class="fit__pic" x="5.5" y="0.75" width="11" height="12.5" rx="1" />
                    <rect class="fit__box" x="5.5" y="0.75" width="11" height="12.5" rx="1.5" />
                  </template>
                  <template v-else>
                    <rect class="fit__pic" x="5.5" y="0.75" width="11" height="12.5" rx="1" />
                    <path class="fit__arrow" d="M3.5 7H0.75M2 5.5 0.75 7 2 8.5M18.5 7h2.75M20 5.5 21.25 7 20 8.5" />
                  </template>
                </svg>
                {{ f.label }}
              </button>
            </div>
            <div
              v-if="box && s.fit === 'cover'"
              v-tip="{ text: 'What to keep', hint: 'The part of the picture that stays when filling' }"
              class="anchor"
              role="radiogroup"
              aria-label="Part of the picture to keep"
            >
              <button
                v-for="a in ANCHORS"
                :key="a"
                type="button"
                role="radio"
                class="anchor__cell"
                :aria-checked="s.anchor === a"
                :aria-label="ANCHOR_LABEL[a]"
                @click="ws.updateSettings({ anchor: a })"
              ><span class="anchor__dot" /></button>
            </div>
          </div>

          <div class="quick" role="radiogroup" aria-label="Common sizes">
            <button
              v-for="p in SIZE_PRESETS"
              :key="p.label"
              v-tip="p.hint"
              type="button"
              role="radio"
              class="key quick__key num"
              :aria-checked="s.width === p.width && s.height === p.height && s.fit === p.fit"
              @click="ws.updateSettings({ width: p.width, height: p.height, fit: p.fit })"
            >{{ p.label }}</button>
          </div>
        </div>
      </Transition>
      <p v-if="sizeNote" class="detail__note detail__note--small">{{ sizeNote }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import Icon from './Icon.vue'
import { useWorkspace } from '@/app/stores/workspace'
import { SCALE_PRESETS, SIZE_PRESETS, hasBox, outputDimensions, shapedDimensions } from '@/app/output'
import type { Anchor, FitMode, ResizeMode } from '@/app/types'

const ANCHORS: Anchor[] = ['tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br']
const ANCHOR_LABEL: Record<Anchor, string> = {
  tl: 'Top left', t: 'Top', tr: 'Top right',
  l: 'Left', c: 'Centre', r: 'Right',
  bl: 'Bottom left', b: 'Bottom', br: 'Bottom right'
}

const MODES: { id: ResizeMode; label: string; hint: string }[] = [
  { id: 'none', label: 'Original', hint: 'Keep the pixel size' },
  { id: 'scale', label: 'Scale', hint: 'A percentage of each image' },
  { id: 'size', label: 'Size', hint: 'A width, a height, or both' }
]

const FITS: { id: FitMode; label: string; hint: string }[] = [
  { id: 'inside', label: 'Fit', hint: 'Fits inside the size and keeps its shape. Never made larger.' },
  { id: 'cover', label: 'Fill', hint: 'Fills the size exactly; the edges that don’t fit are cropped.' },
  { id: 'stretch', label: 'Stretch', hint: 'Squeezed or stretched to the exact size.' }
]

const ws = useWorkspace()
const s = computed(() => ws.settings)
const modeIndex = computed(() => MODES.findIndex(m => m.id === s.value.resizeMode))
const box = computed(() => hasBox(s.value))
const fitIndex = computed(() => Math.max(0, FITS.findIndex(f => f.id === s.value.fit)))

const dimsLabel = computed(() => {
  const it = ws.selected
  if (!it) return ''
  const out = outputDimensions(it, s.value)
  return out ? `${out.width} × ${out.height}` : ''
})

const sizeNote = computed(() => {
  const it = ws.selected
  if (!it || s.value.resizeMode !== 'size') return ''
  if (!s.value.width && !s.value.height) return 'Set a width, a height, or both.'
  if (box.value && s.value.fit !== 'inside') return ''
  const shaped = shapedDimensions(it, s.value)
  const out = outputDimensions(it, s.value)
  if (shaped && out && shaped.width === out.width && shaped.height === out.height) {
    return 'This image is already smaller, so it keeps its size.'
  }
  return ''
})

function readInt(event: Event): number | null {
  const input = event.target as HTMLInputElement
  if (input.value.trim() === '') return null
  const value = Math.round(Number(input.value))
  return Number.isFinite(value) && value > 0 ? Math.min(value, 20000) : NaN
}

function onSide(side: 'width' | 'height', event: Event) {
  const value = readInt(event)
  const input = event.target as HTMLInputElement
  if (Number.isNaN(value)) {
    input.value = String(s.value[side] ?? '')
    return
  }
  ws.updateSettings({ [side]: value })
  input.value = String(value ?? '')
}

function swap() {
  ws.updateSettings({ width: s.value.height, height: s.value.width })
}

function onScale(event: Event) {
  const value = readInt(event)
  const input = event.target as HTMLInputElement
  if (value !== null && !Number.isNaN(value)) ws.updateSettings({ scale: Math.min(value, 100) })
  input.value = String(s.value.scale)
}
</script>

<style scoped>
.switch {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  height: 38px;
  padding: 3px;
  border-radius: 10px;
  background: var(--body-lo);
  box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.16);
}

.switch__thumb {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc((100% - 6px) / 3);
  border-radius: 7px;
  background: var(--body-hi);
  box-shadow: inset 0 1px 0 var(--hl), 0 1px 2px var(--shadow);
  transform: translateX(calc(var(--i) * 100%));
  transition: transform 320ms var(--spring);
}

.switch button {
  position: relative;
  z-index: 1;
  border-radius: 7px;
  font-size: 13px;
  color: var(--ink-2);
  transition: color 200ms;
}

.switch button[aria-checked='true'] {
  color: var(--ink);
  font-weight: 550;
}

.switch button[aria-checked='false']:hover:not(:disabled) {
  color: var(--ink);
}

.detail {
  min-height: 40px;
  margin-top: 10px;
}

.row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.presets {
  display: flex;
  flex: 1;
  gap: 6px;
  min-width: 0;
}

.preset {
  flex: 1;
  justify-content: center;
  height: 32px;
  min-width: 0;
  padding: 0 4px;
  border-radius: 7px;
  font-size: 12.5px;
}

.preset[aria-checked='false'] {
  color: var(--ink-2);
}

.field-wrap {
  position: relative;
  display: flex;
  align-items: center;
  flex: none;
}

.field-wrap .field {
  width: 72px;
  padding-right: 26px;
  text-align: right;
}

.field-wrap--side {
  flex: 1;
  min-width: 0;
}

.field-wrap--side .field {
  width: 100%;
  padding-left: 26px;
}

.field-wrap__lead {
  position: absolute;
  left: 10px;
  font-size: 12px;
  font-weight: 550;
  color: var(--ink-3);
  pointer-events: none;
}

.field-wrap__unit {
  position: absolute;
  right: 9px;
  font-size: 12px;
  color: var(--ink-3);
  pointer-events: none;
}

.field::placeholder {
  color: var(--ink-3);
}

.swap {
  flex: none;
  width: 28px;
  height: 28px;
}

.swap :deep(svg) {
  width: 16px;
  height: 16px;
}

.box {
  display: grid;
  gap: 10px;
}

.fits {
  display: flex;
  align-items: center;
  gap: 8px;
}

.switch--fit {
  flex: 1;
  height: 36px;
}

.fit {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
}

.fit:disabled {
  opacity: 0.45;
  cursor: default;
}

.fit svg {
  width: 22px;
  height: 14px;
  flex: none;
  overflow: visible;
}

.fit__box {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.3;
}

.fit__pic {
  fill: currentColor;
  opacity: 0.5;
}

.fit__spill {
  fill: currentColor;
  opacity: 0.16;
}

.fit__arrow {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* Nine places to keep, each a full cell to click, not a dot to aim at. */
.anchor {
  display: grid;
  grid-template-columns: repeat(3, 12px);
  grid-auto-rows: 12px;
  gap: 1px;
  flex: none;
  padding: 2px;
  border-radius: 8px;
  background: var(--body-lo);
  box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.14);
}

.anchor__cell {
  display: grid;
  place-items: center;
  border-radius: 3px;
}

.anchor__dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--ink-3);
  transition: width 140ms var(--ease), height 140ms var(--ease), background-color 140ms;
}

.anchor__cell:hover .anchor__dot {
  background: var(--ink-2);
}

.anchor__cell[aria-checked='true'] {
  background: var(--body-hi);
  box-shadow: inset 0 1px 0 var(--hl), 0 1px 1.5px var(--shadow);
}

.anchor__cell[aria-checked='true'] .anchor__dot {
  width: 6px;
  height: 6px;
  background: var(--ink);
}

.quick {
  display: grid;
  grid-template-columns: repeat(5, auto);
  gap: 6px;
}

.quick__key {
  justify-content: center;
  height: 28px;
  padding: 0 6px;
  font-size: 12px;
}

.quick__key[aria-checked='false'] {
  color: var(--ink-2);
}

.detail__note {
  font-size: 12.5px;
  color: var(--ink-2);
}

.detail__note--small {
  margin-top: 8px;
  color: var(--ink-3);
}

.detail-enter-active,
.detail-leave-active {
  transition: opacity 120ms, transform 180ms var(--ease);
}

.detail-enter-from,
.detail-leave-to {
  opacity: 0;
  transform: translateY(-3px);
}

@media (min-width: 901px) and (max-height: 760px) {
  .quick {
    display: none;
  }

  .switch {
    height: 34px;
  }

  .box {
    gap: 8px;
  }

  .switch--fit {
    height: 34px;
  }

  .anchor {
    grid-template-columns: repeat(3, 10px);
    grid-auto-rows: 10px;
    padding: 1px;
  }
}
</style>
