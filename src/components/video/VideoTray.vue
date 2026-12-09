<template>
  <div class="tray">
    <TransitionGroup
      ref="list"
      name="item"
      tag="div"
      class="tray__list"
      role="listbox"
      :aria-label="t('video.tray.label')"
      aria-orientation="horizontal"
      @keydown="onKey"
    >
      <div
        v-for="clip in vs.clips"
        :id="`clip-${clip.id}`"
        :key="clip.id"
        v-tip="{ text: clip.file.name, hint: tipFor(clip) }"
        class="item"
        :class="[`is-${stateOf(clip)}`, { 'is-stale': stateOf(clip) === 'stale' }]"
        role="option"
        :aria-selected="clip.id === vs.selectedId"
        :aria-label="`${clip.file.name}, ${statusText(clip)}`"
        :tabindex="clip.id === vs.selectedId ? 0 : -1"
        :draggable="stateOf(clip) === 'done'"
        @dragstart="onDragStart(clip, $event)"
        @click="vs.select(clip.id)"
        @keydown.enter.prevent="vs.select(clip.id)"
        @keydown.space.prevent.stop="vs.select(clip.id)"
      >
        <div class="thumb">
          <img v-if="clip.thumb" :src="clip.thumb" alt="" draggable="false" />
          <span v-if="clip.status === 'error' || clip.job === 'error'" class="thumb__error"><Icon name="alert" /></span>
          <span v-else-if="clip.info" class="thumb__time num">{{ formatTime(lengthOf(clip)) }}</span>
          <span class="thumb__bar" :style="{ '--p': clip.job === 'running' ? clip.progress : 0 }" aria-hidden="true" />
        </div>
        <div class="meta num">
          <template v-if="clip.status === 'opening'"><span>{{ t('video.tray.opening') }}</span></template>
          <template v-else-if="clip.status === 'error'"><span class="meta__bad">{{ t('video.tray.cantOpen') }}</span></template>
          <template v-else-if="clip.job === 'error'"><span class="meta__bad">{{ t('video.tray.failed') }}</span></template>
          <template v-else-if="silent(clip)"><span>{{ t('video.tray.silent') }}</span></template>
          <template v-else-if="clip.job === 'running'"><span>{{ Math.floor(clip.progress * 100) }}%</span></template>
          <template v-else-if="clip.job === 'waiting'"><span>{{ t('video.tray.waiting') }}</span></template>
          <template v-else-if="sizes(clip).size !== null">
            <span><span v-if="!sizes(clip).made" class="approx">≈</span>{{ formatBytes(sizes(clip).size!) }}</span>
            <b :class="{ 'is-worse': sizes(clip).size! > clip.file.size }">{{ formatChange(clip.file.size, sizes(clip).size!) }}</b>
          </template>
          <template v-else><span>{{ formatBytes(clip.file.size) }}</span></template>
        </div>
        <!-- A mouse shortcut only: from the keyboard, ⌫ removes the focused video. -->
        <button
          v-tip="{ text: t('video.bar.remove'), keys: ['⌫'] }"
          class="remove"
          type="button"
          tabindex="-1"
          aria-hidden="true"
          @click.stop="vs.remove(clip.id)"
        ><Icon name="x" /></button>
      </div>
    </TransitionGroup>

    <button
      v-tip="{ text: t('video.bar.add'), hint: t('video.bar.addHint') }"
      class="add"
      type="button"
      :aria-label="t('video.bar.add')"
      :disabled="vs.exportStatus === 'running'"
      @click="emit('add')"
    >
      <Icon name="plus" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref, watch, type ComponentPublicInstance } from 'vue'
import { t } from '@/i18n'
import Icon from '../Icon.vue'
import { useVideo, type Clip } from '@/app/stores/video'
import { formatBytes, formatChange } from '@/app/output'
import { formatTime } from '@/app/video/plan'

const emit = defineEmits<{ (e: 'add'): void }>()
const vs = useVideo()
const list = ref<ComponentPublicInstance | null>(null)

const sizes = (clip: Clip) => vs.sizeOf(clip)
/** No sound, so nothing to make an M4A of */
const silent = (clip: Clip) => vs.silent.includes(clip)
const lengthOf = (clip: Clip) => clip.trim.end - clip.trim.start

/** Where a clip stands, for its look in the tray. */
function stateOf(clip: Clip): 'opening' | 'error' | 'working' | 'waiting' | 'done' | 'stale' | 'idle' {
  if (clip.status === 'opening') return 'opening'
  if (clip.status === 'error' || clip.job === 'error') return 'error'
  if (clip.job === 'running') return 'working'
  if (clip.job === 'waiting') return 'waiting'
  if (silent(clip)) return 'waiting'
  if (sizes(clip).made) return 'done'
  return clip.made ? 'stale' : 'idle'
}

function tipFor(clip: Clip): string {
  if (clip.status === 'error') return clip.error
  if (clip.job === 'error') return clip.exportError
  const dims = clip.info ? ` · ${clip.info.width} × ${clip.info.height}` : ''
  const { size, made } = sizes(clip)
  const after = size === null ? '' : ` → ${made ? '' : '≈ '}${formatBytes(size)}`
  const stale = stateOf(clip) === 'stale' ? ` · ${t('video.tray.again')}` : ''
  return `${formatBytes(clip.file.size)}${after}${dims}${stale}`
}

function statusText(clip: Clip): string {
  if (clip.status === 'opening') return t('video.tray.opening')
  if (clip.status === 'error') return t('video.tray.cantOpen')
  if (clip.job === 'error') return t('video.tray.failed')
  if (clip.job === 'running') return `${Math.floor(clip.progress * 100)}%`
  if (clip.job === 'waiting') return t('video.tray.waiting')
  if (silent(clip)) return t('video.tray.silent')
  const { size, made } = sizes(clip)
  if (size === null) return formatBytes(clip.file.size)
  return `${made ? '' : '≈ '}${formatBytes(size)}, ${formatChange(clip.file.size, size)}`
}

/* The arrows move between videos here, instead of through the video on screen. */
function onKey(event: KeyboardEvent) {
  if (!(event.target instanceof Element) || !event.target.closest('[role="option"]')) return
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    vs.selectOffset(event.key === 'ArrowRight' ? 1 : -1)
  } else if (event.key === 'Home' || event.key === 'End') {
    const clip = event.key === 'Home' ? vs.clips[0] : vs.clips[vs.clips.length - 1]
    if (clip) vs.select(clip.id)
  } else if (event.key === 'Backspace' || event.key === 'Delete') {
    if (vs.selectedId) vs.remove(vs.selectedId)
  } else {
    return
  }
  event.preventDefault()
  event.stopPropagation()
}

/* Drag a finished video out: onto the desktop or a folder (Chrome and Edge), or into an app. */
function onDragStart(clip: Clip, event: DragEvent) {
  const made = clip.made
  const dt = event.dataTransfer
  if (!made || !dt) return
  dt.effectAllowed = 'copy'
  try {
    dt.items.add(made.file)
  } catch {
    // Some browsers don't take files here; the download URL below still works.
  }
  dt.setData('DownloadURL', `${made.file.type}:${made.file.name}:${new URL(made.url, location.href).href}`)
  dt.setData('text/uri-list', made.url)
}

/* Keep the video on screen in view, and keep focus on it when the arrows moved the selection. */
watch(() => vs.selectedId, async (id) => {
  if (!id) return
  const listEl = list.value?.$el as HTMLElement | undefined
  const hadFocus = !!listEl?.contains(document.activeElement)
  await nextTick()
  const el = document.getElementById(`clip-${id}`)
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
  height: 58px;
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

.is-waiting .thumb img,
.is-opening .thumb img {
  opacity: 0.6;
  filter: saturate(0.4);
}

/* How long the part being kept runs, as video thumbnails show it. */
.thumb__time {
  position: absolute;
  right: 4px;
  bottom: 4px;
  padding: 1px 4px;
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 550;
  line-height: 1.35;
  color: #fff;
  background: rgb(14 15 14 / 0.72);
}

/* The export's progress, along the thumbnail's foot. */
.thumb__bar {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 3px;
  background: var(--led);
  box-shadow: 0 0 6px color-mix(in srgb, var(--led) 70%, transparent);
  opacity: 0;
  transform: scaleX(var(--p));
  transform-origin: left;
  transition: transform 300ms linear, opacity 200ms;
}

.is-working .thumb__bar {
  opacity: 1;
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

.approx {
  margin-right: 1px;
  color: var(--ink-3);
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
  width: 58px;
  height: 58px;
  border-radius: 8px;
  color: var(--ink-3);
  box-shadow: inset 0 0 0 1.5px var(--line-strong);
  transition: color 150ms, box-shadow 150ms, transform 100ms;
}

.add:hover:not(:disabled) {
  color: var(--ink);
  box-shadow: inset 0 0 0 1.5px var(--ink-3);
}

.add:active:not(:disabled) {
  transform: translateY(1px);
}

.add:disabled {
  opacity: 0.4;
  cursor: default;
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
