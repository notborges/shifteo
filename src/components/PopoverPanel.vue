<template>
  <div ref="panel" class="popover" role="dialog" :aria-label="label" :style="{ '--width': `${width}px` }">
    <header class="popover__head">
      <h3>{{ title }}</h3>
      <slot name="action" />
    </header>
    <slot />
    <button v-if="allLabel" class="popover__all" type="button" @click="emit('all')">{{ allLabel }}</button>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

/*
 * A panel that opens above a tool button. It sits in the same wrapper as its button, so a
 * click on the button toggles it rather than closing and reopening it; anywhere else closes it.
 */

defineProps<{
  title: string
  /** The dialog's accessible name. */
  label: string
  width: number
  /** Text for a button that applies these settings to every image; none when there's one image. */
  allLabel?: string
}>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'all'): void }>()

const panel = ref<HTMLElement | null>(null)

function onOutside(event: PointerEvent) {
  if (panel.value?.parentElement?.contains(event.target as Node)) return
  emit('close')
}

function onEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => {
  document.addEventListener('pointerdown', onOutside)
  window.addEventListener('keydown', onEscape)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutside)
  window.removeEventListener('keydown', onEscape)
})
</script>

<style scoped>
.popover {
  position: absolute;
  right: -40px;
  bottom: calc(100% + 10px);
  z-index: 20;
  width: var(--width);
  padding: 16px 16px 14px;
  border-radius: 14px;
  background: var(--body-hi);
  box-shadow: inset 0 1px 0 var(--hl), 0 0 0 0.5px var(--cap-seam), 0 16px 40px -12px var(--shadow);
  transform-origin: 80% 100%;
}

.popover__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.popover__head h3 {
  font-size: 13px;
  font-weight: 600;
}

.popover__head :slotted(button) {
  font-size: 12.5px;
  color: var(--ink-2);
}

.popover__head :slotted(button:hover) {
  color: var(--ink);
}

.popover__all {
  width: 100%;
  height: 34px;
  margin-top: 14px;
  border-radius: 8px;
  font-size: 12.5px;
  font-weight: 550;
  background: var(--cap);
  box-shadow: inset 0 1px 0 var(--hl), 0 0 0 0.5px var(--cap-seam), 0 1.5px 0 var(--cap-skirt), 0 2px 3px var(--cap-drop);
  transition: transform 80ms, box-shadow 80ms;
}

.popover__all:active {
  transform: translateY(2px);
  box-shadow: inset 0 1px 0 var(--hl), 0 0 0 0.5px var(--cap-seam);
}

/* On a phone it docks at the bottom, over the download key, leaving the most of the picture in view. */
@media (max-width: 900px) {
  .popover {
    position: fixed;
    right: 12px;
    bottom: calc(12px + env(safe-area-inset-bottom));
    left: 12px;
    z-index: 40;
    width: auto;
    max-height: calc(100dvh - 140px);
    overflow-y: auto;
  }
}
</style>
