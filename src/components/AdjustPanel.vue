<template>
  <PopoverPanel
    :title="t('adjust.title')"
    :label="t('result.adjustLabel')"
    :width="300"
    :all-label="ws.items.length > 1 ? t('adjust.all', { n: ws.items.length }) : undefined"
    @close="emit('close')"
    @all="copyToAll"
  >
    <template #action>
      <button v-if="edited" type="button" @click="reset">{{ t('adjust.reset') }}</button>
    </template>

    <div v-for="a in SLIDERS" :key="a.key" class="slider-row">
      <label :for="`adj-${a.key}`">{{ a.label }}</label>
      <output class="num" :for="`adj-${a.key}`">{{ signed(item.edits[a.key]) }}</output>
      <input
        :id="`adj-${a.key}`"
        type="range"
        :min="a.min"
        max="100"
        step="1"
        :value="item.edits[a.key]"
        @input="ws.updateEdits(item.id, { [a.key]: Number(($event.target as HTMLInputElement).value) })"
        @dblclick="ws.updateEdits(item.id, { [a.key]: 0 })"
      />
    </div>

    <div class="looks">
      <span class="looks__label">{{ t('adjust.look') }}</span>
      <div class="looks__list" role="radiogroup" :aria-label="t('adjust.look')">
        <button
          v-for="f in looks"
          :key="f"
          type="button"
          role="radio"
          class="look"
          :aria-checked="item.edits.filter === f"
          @click="ws.updateEdits(item.id, { filter: f })"
        >{{ t(`adjust.looks.${f}`) }}</button>
      </div>
    </div>
  </PopoverPanel>
</template>

<script setup lang="ts">
import { t } from '@/i18n'
import { computed } from 'vue'
import PopoverPanel from './PopoverPanel.vue'
import { useWorkspace } from '@/app/stores/workspace'
import { useToastStore } from '@/app/stores/toast'
import { hasTone } from '@/app/pixels'
import { FILTER_PRESETS, type FilterPreset } from '@/constants/image'
import type { WorkItem } from '@/app/types'

const props = defineProps<{ item: WorkItem }>()
const emit = defineEmits<{ (e: 'close'): void }>()

type SliderKey = 'brightness' | 'contrast' | 'saturation' | 'sharpness'
const SLIDERS: { key: SliderKey; label: string; min: number }[] = [
  { key: 'brightness', get label() { return t('adjust.brightness') }, min: -100 },
  { key: 'contrast', get label() { return t('adjust.contrast') }, min: -100 },
  { key: 'saturation', get label() { return t('adjust.saturation') }, min: -100 },
  { key: 'sharpness', get label() { return t('adjust.sharpen') }, min: 0 }
]
const looks: FilterPreset[] = ['none', ...FILTER_PRESETS]

const ws = useWorkspace()
const edited = computed(() => hasTone(props.item.edits))

function signed(v: number) {
  if (v === 0) return '0'
  return v > 0 ? `+${v}` : `−${Math.abs(v)}`
}

function reset() {
  ws.updateEdits(props.item.id, { brightness: 0, contrast: 0, saturation: 0, sharpness: 0, filter: 'none' })
}

function copyToAll() {
  ws.copyEditsToAll(props.item.id)
  useToastStore().success(t('adjust.copied'), t('adjust.copiedHint', { n: ws.items.length }))
}
</script>

<style scoped>
.slider-row {
  margin-bottom: 6px;
}

.looks {
  margin-top: 10px;
}

.looks__label {
  display: block;
  margin-bottom: 6px;
  font-size: 12.5px;
  color: var(--ink-2);
}

.looks__list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.look {
  height: 26px;
  padding: 0 9px;
  border-radius: 6px;
  font-size: 12px;
  color: var(--ink-2);
  box-shadow: inset 0 0 0 1px var(--line);
  transition: background-color 150ms, color 150ms;
}

.look:hover {
  color: var(--ink);
}

.look[aria-checked='true'] {
  color: var(--on-signal);
  background: var(--signal);
  box-shadow: none;
}
</style>
