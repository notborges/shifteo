<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div v-if="open" class="backdrop" @pointerdown.self="emit('close')">
        <div ref="sheet" class="sheet" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title" tabindex="-1">
          <header class="sheet__head">
            <h2 id="shortcuts-title">{{ t('shortcuts.title') }}</h2>
            <button v-tip="{ text: t('shortcuts.close'), keys: ['Esc'] }" class="tool" type="button" :aria-label="t('shortcuts.close')" @click="emit('close')"><Icon name="x" /></button>
          </header>
          <div class="cols">
            <section v-for="group in groups" :key="group.title">
              <h3>{{ t(`shortcuts.group.${group.title.toLowerCase()}` as MessageKey) }}</h3>
              <dl>
                <div v-for="row in group.rows" :key="row.label" class="row">
                  <dt>{{ row.label }}</dt>
                  <dd><kbd v-for="k in row.keys" :key="k">{{ k }}</kbd></dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { t, type MessageKey } from '@/i18n'
import { computed, nextTick, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { SHORTCUTS, VIDEO_SHORTCUTS } from '@/app/commands'

const props = defineProps<{ open: boolean; video?: boolean }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const sheet = ref<HTMLElement | null>(null)

/** The shortcuts sheet, grouped, from the same list the key handler uses. */
const IMAGE_GROUPS = (['Images', 'Output', 'Edit', 'Compare'] as const).map(title => ({
  title,
  rows: SHORTCUTS.filter(s => s.group === title)
}))
const VIDEO_GROUPS = (['Playback', 'Trim', 'Output', 'Compare'] as const).map(title => ({
  title,
  rows: VIDEO_SHORTCUTS.filter(s => s.group === title)
}))
const groups = computed(() => (props.video ? VIDEO_GROUPS : IMAGE_GROUPS))

/* Focus moves into the sheet while it is open, and back to where it was when it closes. */
let opener: HTMLElement | null = null
watch(() => props.open, async (on) => {
  if (!on) {
    opener?.focus()
    opener = null
    return
  }
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  await nextTick()
  sheet.value?.focus()
})
</script>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 900;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgb(0 0 0 / 0.32);
}

.sheet {
  width: min(720px, 100%);
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  padding: 18px 22px 22px;
  border-radius: 16px;
  background: var(--body);
  box-shadow: inset 0 1px 0 var(--hl), 0 0 0 0.5px var(--cap-seam), 0 24px 60px -20px rgb(0 0 0 / 0.5);
  outline: none;
}

.sheet__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.sheet__head h2 {
  font-size: 15px;
  font-weight: 600;
}

.cols {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 22px 36px;
}

h3 {
  margin-bottom: 6px;
  font-size: 12.5px;
  font-weight: 550;
  color: var(--ink-3);
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 0;
  border-bottom: 1px solid var(--line);
  font-size: 13px;
}

dd {
  display: flex;
  gap: 4px;
}

kbd {
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 5px;
  font: inherit;
  font-size: 11.5px;
  font-weight: 550;
  line-height: 22px;
  text-align: center;
  color: var(--ink-2);
  background: var(--cap);
  box-shadow: inset 0 1px 0 var(--hl), 0 0 0 0.5px var(--cap-seam), 0 1px 0 var(--cap-skirt);
}

.sheet-enter-active,
.sheet-leave-active {
  transition: opacity 160ms var(--ease);
}

.sheet-enter-active .sheet,
.sheet-leave-active .sheet {
  transition: transform 260ms var(--spring), opacity 160ms;
}

.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;
}

.sheet-enter-from .sheet,
.sheet-leave-to .sheet {
  opacity: 0;
  transform: translateY(8px) scale(0.98);
}

@media (max-width: 640px) {
  .cols {
    grid-template-columns: 1fr;
  }
}
</style>
