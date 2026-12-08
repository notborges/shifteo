<template>
  <PopoverPanel
    title="Effects"
    label="Effects"
    :width="352"
    :all-label="ws.items.length > 1 ? `Use this effect on all ${ws.items.length} images` : undefined"
    @close="emit('close')"
    @all="copyToAll"
  >
    <template #action>
      <button v-if="current.kind !== 'none'" type="button" @click="choose('none')">Remove</button>
    </template>

    <!-- Each choice is shown on this picture, so you see what you'll get before picking it. -->
    <div class="tiles" role="radiogroup" aria-label="Effect">
      <button
        v-for="t in tiles"
        :key="t.kind"
        type="button"
        role="radio"
        class="tile"
        :aria-checked="current.kind === t.kind"
        @click="choose(t.kind)"
      >
        <canvas :ref="(el) => setThumb(t.kind, el as HTMLCanvasElement | null)" class="tile__pic" width="128" height="128" />
        <span class="tile__name">{{ t.label }}</span>
      </button>
    </div>

    <div v-if="spec" class="controls">
      <div class="slider-row">
        <label for="fx-size">{{ spec.sizeLabel }}</label>
        <output class="num" for="fx-size">{{ current.size }}{{ spec.unit ? ` ${spec.unit}` : '' }}</output>
        <input
          id="fx-size"
          type="range"
          :min="spec.min"
          :max="spec.max"
          step="1"
          :value="current.size"
          @input="set({ size: Number(($event.target as HTMLInputElement).value) })"
          @dblclick="set({ size: spec.size })"
        />
      </div>
      <div class="styles" role="radiogroup" :aria-label="`${spec.label} style`" :style="{ '--n': spec.styles.length }">
        <button
          v-for="st in spec.styles"
          :key="st.id"
          type="button"
          role="radio"
          class="key styles__key"
          :aria-checked="current.style === st.id"
          @click="set({ style: st.id })"
        >{{ st.label }}</button>
      </div>
    </div>
    <p v-else class="note">Turn the picture into pixels, dots, characters or ink. Applied after light and colour.</p>
  </PopoverPanel>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, watch } from 'vue'
import PopoverPanel from './PopoverPanel.vue'
import { useWorkspace } from '@/app/stores/workspace'
import { useToastStore } from '@/app/stores/toast'
import { EFFECTS, NO_EFFECT, applyEffect, effectFor, specOf, type Effect, type EffectKind } from '@/app/effects'
import { applyTone } from '@/app/pixels'
import { drawEdited, loadBitmap } from '@/app/render'
import type { WorkItem } from '@/app/types'

const props = defineProps<{ item: WorkItem }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const ws = useWorkspace()
const current = computed<Effect>(() => props.item.edits.effect ?? NO_EFFECT)
const spec = computed(() => specOf(current.value.kind))
const tiles = [{ kind: 'none' as EffectKind, label: 'None' }, ...EFFECTS.map(e => ({ kind: e.kind as EffectKind, label: e.label }))]

function choose(kind: EffectKind) {
  // Coming back to the same effect keeps its settings; a new one starts from its defaults.
  if (kind === current.value.kind) return
  ws.updateEdits(props.item.id, { effect: effectFor(kind) })
}

function set(patch: Partial<Effect>) {
  ws.updateEdits(props.item.id, { effect: { ...current.value, ...patch } })
}

function copyToAll() {
  for (const it of ws.items) {
    if (it.id !== props.item.id) ws.updateEdits(it.id, { effect: { ...current.value } })
  }
  useToastStore().success('Effect copied', `All ${ws.items.length} images now use ${spec.value?.label ?? 'no effect'}.`)
}

/* Thumbnails: the middle of this picture, with its light and colour, through each effect. */

const thumbs = new Map<EffectKind, HTMLCanvasElement>()
function setThumb(kind: EffectKind, el: HTMLCanvasElement | null) {
  if (el) thumbs.set(kind, el)
  else thumbs.delete(kind)
}

/** Thumbnails are drawn this many pixels square, from a crop this many pixels across. */
const THUMB_PX = 128
const THUMB_SOURCE_PX = 360
/** Effects are shown a little larger than life, so their texture reads at thumbnail size. */
const THUMB_SCALE = 0.55
/** Light edits and effect settings arrive on every step of a slider; the tiles follow once it stops. */
const SETTLE_MS = 120

let token = 0
let settle: ReturnType<typeof setTimeout> | null = null

async function drawThumbs() {
  const it = props.item
  if (!it.previewUrl) return
  const mine = ++token
  const bitmap = await loadBitmap(it.previewUrl)
  if (mine !== token) return
  // A square from the middle of the edited picture, at the thumbnail's size.
  const full = document.createElement('canvas')
  drawEdited(full, bitmap, it.edits, { applyCrop: true, maxEdge: THUMB_SOURCE_PX })
  const side = Math.min(full.width, full.height)
  const base = document.createElement('canvas')
  base.width = base.height = THUMB_PX
  const bctx = base.getContext('2d', { willReadFrequently: true })!
  bctx.imageSmoothingQuality = 'high'
  bctx.drawImage(full, (full.width - side) / 2, (full.height - side) / 2, side, side, 0, 0, THUMB_PX, THUMB_PX)
  const plain = applyTone(bctx.getImageData(0, 0, THUMB_PX, THUMB_PX), it.edits)
  for (const t of tiles) {
    const canvas = thumbs.get(t.kind)
    if (!canvas) continue
    const effect = t.kind === current.value.kind ? current.value : effectFor(t.kind)
    const out = t.kind === 'none' ? plain : applyEffect(plain, effect, THUMB_SCALE)
    canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(out.data), THUMB_PX, THUMB_PX), 0, 0)
  }
}

function redrawSoon() {
  if (settle) clearTimeout(settle)
  settle = setTimeout(() => {
    drawThumbs().catch(error => console.error('[Shifteo] Could not draw the effect previews', error))
  }, SETTLE_MS)
}

// The tiles show this picture with all its edits, and the chosen effect with its settings.
watch(() => JSON.stringify([props.item.id, props.item.previewUrl, props.item.edits]), redrawSoon)

onMounted(async () => {
  await nextTick()
  redrawSoon()
})
onBeforeUnmount(() => {
  if (settle) clearTimeout(settle)
})
</script>

<style scoped>
.tiles {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px 8px;
}

.tile {
  display: grid;
  gap: 5px;
  justify-items: center;
  min-width: 0;
  font-size: 11.5px;
  color: var(--ink-2);
  transition: color 150ms;
}

.tile__pic {
  width: 100%;
  aspect-ratio: 1;
  border-radius: 8px;
  background: var(--body-lo);
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.06);
  transition: transform 200ms var(--spring), box-shadow 150ms;
}

.tile:hover {
  color: var(--ink);
}

.tile:hover .tile__pic {
  transform: translateY(-2px);
}

.tile[aria-checked='true'] {
  color: var(--ink);
  font-weight: 550;
}

.tile[aria-checked='true'] .tile__pic {
  box-shadow: 0 0 0 2px var(--body-hi), 0 0 0 3.5px var(--ink);
}

.tile:focus-visible {
  outline: none;
}

.tile:focus-visible .tile__pic {
  outline: 2px solid var(--ink);
  outline-offset: 3px;
}

.controls {
  display: grid;
  gap: 10px;
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}

.styles {
  display: grid;
  grid-template-columns: repeat(var(--n), 1fr);
  gap: 6px;
}

.styles__key {
  justify-content: center;
  height: 30px;
  font-size: 12px;
}

.styles__key[aria-checked='false'] {
  color: var(--ink-2);
}

.note {
  margin-top: 12px;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--ink-2);
}
</style>
