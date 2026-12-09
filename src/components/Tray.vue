<template>
  <div class="tray">
    <TransitionGroup ref="list" name="item" tag="div" class="tray__list" role="listbox" :aria-label="t('tray.label')" aria-orientation="horizontal">
      <div
        v-for="item in ws.items"
        :id="`item-${item.id}`"
        :key="item.id"
        class="item"
        :class="[`is-${item.status}`, { 'is-stale': item.status !== 'done' && item.result }]"
        role="option"
        :aria-selected="item.id === ws.selected?.id"
        :aria-label="`${item.name}, ${statusText(item)}`"
        v-tip="{ text: item.name, hint: tipFor(item) + (item.result && item.status === 'done' ? ' · Drag it out to save' : '') }"
        :tabindex="item.id === ws.selected?.id ? 0 : -1"
        :draggable="!!item.result && item.status === 'done'"
        @dragstart="onDragStart(item, $event)"
        @click="ws.select(item.id)"
        @keydown.enter.prevent="ws.select(item.id)"
        @keydown.space.prevent="ws.select(item.id)"
      >
        <div class="thumb">
          <img v-if="item.thumbUrl" :src="item.thumbUrl" alt="" draggable="false" />
          <span v-if="item.status === 'error'" class="thumb__error"><Icon name="alert" /></span>
          <span class="thumb__sweep" aria-hidden="true" />
        </div>
        <div class="meta num">
          <template v-if="item.status === 'error'"><span class="meta__bad">{{ t('tray.failed') }}</span></template>
          <template v-else-if="item.result">
            <span>{{ formatBytes(item.result.size) }}</span>
            <b :class="{ 'is-worse': item.result.size > item.size }">{{ formatChange(item.size, item.result.size) }}</b>
          </template>
          <template v-else>
            <span>{{ item.status === 'working' ? `${Math.round(item.progress * 100)}%` : t('tray.waiting') }}</span>
          </template>
        </div>
        <!-- A mouse shortcut only: from the keyboard, ⌫ removes the focused image. -->
        <button
          class="remove"
          type="button"
          tabindex="-1"
          aria-hidden="true"
          v-tip="{ text: t('effects.remove'), keys: ['⌫'] }"
          @click.stop="ws.remove(item.id)"
        ><Icon name="x" /></button>
      </div>
    </TransitionGroup>

    <button v-tip="{ text: t('tray.add'), keys: ['O'], hint: t('tray.addHint') }" class="add" type="button" :aria-label="t('tray.add')" @click="emit('add')">
      <Icon name="plus" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { t } from '@/i18n'
import { nextTick, ref, watch, type ComponentPublicInstance } from 'vue'
import Icon from './Icon.vue'
import { useWorkspace } from '@/app/stores/workspace'
import { formatBytes, formatChange, outputFilename } from '@/app/output'
import type { WorkItem } from '@/app/types'

const emit = defineEmits<{ (e: 'add'): void }>()
const ws = useWorkspace()
const list = ref<ComponentPublicInstance | null>(null)

function tipFor(item: WorkItem): string {
  const dims = item.width ? ` · ${item.width} × ${item.height}` : ''
  if (item.status === 'error') return item.error ?? t('tray.failed')
  if (item.result) return `${formatBytes(item.size)} → ${formatBytes(item.result.size)}${dims}`
  return `${formatBytes(item.size)}${dims}`
}

function statusText(item: WorkItem): string {
  if (item.status === 'error') return t('tray.statusFailed')
  if (item.result) return `${formatBytes(item.result.size)}, ${formatChange(item.size, item.result.size)}`
  return item.status === 'working' ? t('tray.statusConverting') : t('tray.statusWaiting')
}

/*
 * Drag a finished image out of the tray: onto the desktop or a folder (Chrome and Edge), or
 * into another web page or app that takes files.
 */
function onDragStart(item: WorkItem, event: DragEvent) {
  const r = item.result
  const dt = event.dataTransfer
  if (!r || !dt) return
  const name = outputFilename(item.name, r.format)
  const file = new File([r.blob], name, { type: r.blob.type })
  dt.effectAllowed = 'copy'
  try {
    dt.items.add(file)
  } catch {
    // Some browsers don't take files here; the download URL below still works.
  }
  dt.setData('DownloadURL', `${r.blob.type}:${name}:${new URL(r.url, location.href).href}`)
  dt.setData('text/uri-list', r.url)
}

/* Keep the selected image in view, and keep focus on it when the arrows moved the selection. */
watch(() => ws.selected?.id, async (id) => {
  if (!id) return
  const listEl = list.value?.$el as HTMLElement | undefined
  const hadFocus = !!listEl?.contains(document.activeElement)
  await nextTick()
  const el = document.getElementById(`item-${id}`)
  if (hadFocus) el?.focus({ preventScroll: true })
  el?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
})
</script>

<style scoped>
.tray {
  display: flex;
  gap: 10px;
  /* Room for the selected ring and the lift on hover: a scroller clips everything outside it. */
  margin-top: -4px;
  padding: 8px 4px 2px;
  overflow-x: auto;
  scrollbar-width: none;
}

.tray::-webkit-scrollbar {
  display: none;
}

.tray__list {
  display: flex;
  gap: 10px;
}

.item {
  position: relative;
  flex: none;
  width: 92px;
  border-radius: 8px;
  cursor: pointer;
  outline-offset: 2px;
}

.thumb {
  position: relative;
  width: 92px;
  height: 66px;
  overflow: hidden;
  border-radius: 8px;
  background: var(--body-lo);
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.06);
  transition: transform 260ms var(--spring), box-shadow 200ms;
}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: opacity 200ms, filter 200ms;
}

.item:hover .thumb {
  transform: translateY(-2px);
}

.item[aria-selected='true'] .thumb {
  box-shadow: 0 0 0 2px var(--body), 0 0 0 3.5px var(--ink);
}

.is-waiting:not(.is-stale) .thumb img {
  opacity: 0.6;
  filter: saturate(0.4);
}

/* A thin light sweeps across while the image is being encoded. */
.thumb__sweep {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 40%;
  height: 2px;
  background: #fff;
  opacity: 0;
  transform: translateX(-100%);
  box-shadow: 0 0 6px rgb(255 255 255 / 0.8);
}

.is-working .thumb__sweep {
  opacity: 0.9;
  animation: sweep 900ms var(--ease) infinite;
}

@keyframes sweep {
  to { transform: translateX(250%); }
}

.thumb__error {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: #fff;
  background: rgb(120 20 20 / 0.55);
}

.thumb__error svg {
  width: 20px;
  height: 20px;
}

.meta {
  display: flex;
  justify-content: space-between;
  gap: 4px;
  margin-top: 6px;
  font-size: 12px;
  color: var(--ink-2);
  white-space: nowrap;
}

.meta b {
  font-weight: 550;
  color: var(--good);
}

.meta b.is-worse,
.meta__bad {
  color: var(--bad);
}

.is-stale .meta {
  opacity: 0.55;
}

.remove {
  position: absolute;
  top: 4px;
  right: 4px;
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  color: #fff;
  background: rgb(20 20 18 / 0.72);
  opacity: 0;
  transform: scale(0.8);
  transition: opacity 150ms, transform 180ms var(--spring);
}

.remove svg {
  width: 11px;
  height: 11px;
  stroke-width: 2;
}

.item:hover .remove,
.item:focus-within .remove,
.remove:focus-visible {
  opacity: 1;
  transform: none;
}

@media (hover: none) {
  .remove {
    opacity: 1;
    transform: none;
  }
}

.add {
  display: grid;
  place-items: center;
  flex: none;
  width: 66px;
  height: 66px;
  border-radius: 8px;
  color: var(--ink-3);
  box-shadow: inset 0 0 0 1.5px var(--line-strong);
  transition: color 150ms, box-shadow 150ms, transform 100ms;
}

.add:hover {
  color: var(--ink);
  box-shadow: inset 0 0 0 1.5px var(--ink-3);
}

.add:active {
  transform: translateY(1px);
}

.add svg {
  width: 18px;
  height: 18px;
}

.item-enter-active {
  transition: opacity 250ms, transform 300ms var(--spring);
}

.item-leave-active {
  position: absolute;
  transition: opacity 180ms, transform 200ms var(--ease);
}

.item-enter-from,
.item-leave-to {
  opacity: 0;
  transform: scale(0.85);
}

.item-move {
  transition: transform 280ms var(--ease);
}
</style>
