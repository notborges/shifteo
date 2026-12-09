<template>
  <section aria-labelledby="format-title">
    <header class="group__head">
      <h2 id="format-title" class="group__title">{{ t('format.title') }}</h2>
      <span class="group__aside">{{ scope }}</span>
    </header>

    <div class="keys" role="radiogroup" aria-labelledby="format-title">
      <button
        v-for="(f, i) in PRIMARY_FORMATS"
        :key="f.id"
        v-tip="{ text: f.label, keys: [String(i + 1)], hint: estimate(f.id) }"
        type="button"
        role="radio"
        class="key fkey"
        :aria-checked="ws.settings.format === f.id"
        :aria-label="f.label"
        @pointerenter="ws.warmFormat(f.id)"
        @focus="ws.warmFormat(f.id)"
        @click="ws.updateSettings({ format: f.id })"
      >
        {{ f.short }}
        <span class="led" />
      </button>
    </div>

    <p v-if="!showBackground" class="note">
      <Transition name="note" mode="out-in">
        <span :key="current.id">{{ current.hint }}</span>
      </Transition>
    </p>
    <div v-else class="bg" role="radiogroup" :aria-label="t('format.transparentLabel')">
      <span class="bg__label">{{ t('format.transparent') }}</span>
      <button
        v-for="c in SWATCHES"
        :key="c.hex"
        v-tip="c.name"
        type="button"
        role="radio"
        class="swatch"
        :style="{ '--c': c.hex }"
        :aria-checked="ws.settings.background === c.hex"
        :aria-label="c.name"
        @click="ws.updateSettings({ background: c.hex })"
      />
      <label v-tip="t('format.anyColour')" class="swatch swatch--pick" :style="{ '--c': ws.settings.background }" :class="{ 'is-on': !SWATCHES.some(c => c.hex === ws.settings.background) }">
        <input type="color" :value="ws.settings.background" :aria-label="t('format.anyColour')" @change="ws.updateSettings({ background: ($event.target as HTMLInputElement).value })" />
      </label>
    </div>

    <p class="others">
      {{ t('format.also') }}
      <button
        v-for="f in OTHER_FORMATS"
        :key="f.id"
        v-tip="{ text: f.label, hint: f.hint }"
        type="button"
        class="other"
        :aria-pressed="ws.settings.format === f.id"
        @click="ws.updateSettings({ format: f.id })"
      >{{ f.label }}</button>
    </p>
  </section>
</template>

<script setup lang="ts">
import { t } from '@/i18n'
import { computed } from 'vue'
import { useWorkspace } from '@/app/stores/workspace'
import { ALL_FORMATS, OTHER_FORMATS, PRIMARY_FORMATS, formatBytes, targetFormat } from '@/app/output'
import type { OutputChoice } from '@/app/types'

const ws = useWorkspace()

const current = computed(() => ALL_FORMATS.find(f => f.id === ws.settings.format) ?? PRIMARY_FORMATS[0]!)

/* The key for the format in use says what it is producing right now. */
function estimate(id: OutputChoice): string | undefined {
  if (id !== ws.settings.format) return undefined
  const { after, before, done } = ws.totals
  if (!done) return t('format.inUse')
  return `${t('format.inUse')} · ${formatBytes(before)} → ${formatBytes(after)}`
}

const SWATCHES = [
  { hex: '#ffffff', get name() { return t('format.white') } },
  { hex: '#000000', get name() { return t('format.black') } }
]

/** JPEG has no transparency; offer a colour when an image going to JPEG has see-through parts. */
const showBackground = computed(() =>
  ws.items.some(i => i.result?.hasAlpha && targetFormat(i, ws.settings) === 'jpeg')
)

const scope = computed(() => {
  const n = ws.items.length
  if (n === 0) return t('scope.none')
  return t('scope.some', { n })
})
</script>

<style scoped>
.keys {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.fkey {
  justify-content: space-between;
  height: 46px;
  padding: 0 11px 0 12px;
  font-size: 14px;
}

.fkey .led {
  align-self: flex-start;
  margin-top: 9px;
}

.note {
  min-height: 18px;
  margin-top: 12px;
  font-size: 12.5px;
  color: var(--ink-2);
}

.others {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-top: 6px;
  font-size: 12.5px;
  color: var(--ink-3);
}

.other {
  padding: 2px 6px;
  border-radius: 5px;
  color: var(--ink-2);
  transition: background-color 150ms, color 150ms;
}

.other:hover {
  color: var(--ink);
}

.other[aria-pressed='true'] {
  color: var(--ink);
  background: var(--body-lo);
  box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.12);
}

@media (min-width: 901px) and (max-height: 940px) {
  .fkey {
    height: 42px;
  }

  .note {
    margin-top: 10px;
  }
}

@media (min-width: 901px) and (max-height: 680px) {
  .note {
    display: none;
  }
}

.bg {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 18px;
  margin-top: 12px;
  font-size: 12.5px;
  color: var(--ink-2);
}

.bg__label {
  margin-right: 2px;
}

.swatch {
  position: relative;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--c);
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.18);
  cursor: pointer;
}

.swatch[aria-checked='true'] {
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.18), 0 0 0 2px var(--body), 0 0 0 3.5px var(--ink);
}

.swatch--pick {
  background: conic-gradient(#f43, #fd3, #3d6, #3af, #a4f, #f43);
}

.swatch--pick.is-on {
  background: var(--c);
}

.swatch--pick input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

.note-enter-active,
.note-leave-active {
  transition: opacity 120ms, transform 160ms var(--ease);
}

.note-enter-from {
  opacity: 0;
  transform: translateY(3px);
}

.note-leave-to {
  opacity: 0;
  transform: translateY(-3px);
}
</style>
