<template>
  <div v-if="vs.info && vs.status === 'ready'" class="vbar">
    <div class="transport">
      <button
        v-tip="{ text: vs.playing ? t('video.bar.pause') : t('video.bar.play'), keys: ['Space'] }"
        class="key play video-play"
        type="button"
        :aria-label="vs.playing ? t('video.bar.pause') : t('video.bar.play')"
        :disabled="!vs.playable"
        @click="vs.playing = !vs.playing"
      ><Icon :name="vs.playing ? 'pause' : 'play'" /></button>

      <div
        ref="track"
        class="timeline"
        :class="{ 'is-dragging': dragging }"
        @pointerdown="onTrackDown"
      >
        <canvas ref="strip" class="timeline__strip" aria-hidden="true" />
        <span class="timeline__shade" :style="{ left: 0, width: pct(vs.trim.start) }" aria-hidden="true" />
        <span class="timeline__shade" :style="{ left: pct(vs.trim.end), right: 0 }" aria-hidden="true" />
        <span class="timeline__keep" :class="{ 'is-trimmed': vs.trimmed }" :style="{ left: pct(vs.trim.start), width: pct(vs.trim.end - vs.trim.start) }" aria-hidden="true" />

        <button
          v-tip="dragging ? null : { text: t('video.bar.start'), hint: t('video.bar.startHint') }"
          class="handle handle--start"
          type="button"
          role="slider"
          :aria-label="t('video.bar.start')"
          :aria-valuemin="0"
          :aria-valuemax="Math.round(duration)"
          :aria-valuenow="Math.round(vs.trim.start * 10) / 10"
          :aria-valuetext="formatTime(vs.trim.start, true)"
          :style="{ left: pct(vs.trim.start) }"
          @pointerdown.stop="startHandle($event, 'start')"
          @keydown="onHandleKey($event, 'start')"
        ><span class="handle__grip" /></button>
        <button
          v-tip="dragging ? null : { text: t('video.bar.end'), hint: t('video.bar.endHint') }"
          class="handle handle--end"
          type="button"
          role="slider"
          :aria-label="t('video.bar.end')"
          :aria-valuemin="0"
          :aria-valuemax="Math.round(duration)"
          :aria-valuenow="Math.round(vs.trim.end * 10) / 10"
          :aria-valuetext="formatTime(vs.trim.end, true)"
          :style="{ left: pct(vs.trim.end) }"
          @pointerdown.stop="startHandle($event, 'end')"
          @keydown="onHandleKey($event, 'end')"
        ><span class="handle__grip" /></button>

        <span
          class="playhead"
          role="slider"
          tabindex="0"
          :aria-label="t('video.bar.position')"
          :aria-valuemin="0"
          :aria-valuemax="Math.round(duration)"
          :aria-valuenow="Math.round(vs.time * 10) / 10"
          :aria-valuetext="formatTime(vs.time, true)"
          :style="{ left: pct(vs.time) }"
          @keydown="onPlayheadKey"
        />
      </div>

      <span class="clock num"><b>{{ formatTime(vs.time, !vs.playing) }}</b> / {{ formatTime(duration) }}</span>
    </div>

    <div class="info">
      <div class="info__text">
        <span v-tip="vs.file && vs.file.name.length > 28 ? vs.file.name : null" class="info__name">{{ vs.file?.name }}</span>
        <span class="info__sizes num">
          {{ formatBytes(vs.file?.size ?? 0) }}
          <span class="arrow" aria-hidden="true">→</span>
          <span class="sr-only">{{ t('result.to') }}</span>
          <strong v-if="afterBytes !== null"><span v-if="!fresh" class="approx">≈</span>{{ after.value }}<span class="unit">{{ after.unit }}</span></strong>
          <strong v-else class="pending">…</strong>
        </span>
        <span v-if="vs.trimmed" class="info__trim num">
          {{ t('video.bar.trimmed', { length: formatTime(vs.trim.end - vs.trim.start) }) }}
          <button class="info__reset" type="button" @click="vs.setTrim(0, duration)">{{ t('video.bar.reset') }}</button>
        </span>
      </div>

      <div class="tools" role="toolbar" :aria-label="t('video.bar.tools')">
        <button v-tip="{ text: t('video.bar.markIn'), keys: ['I'] }" class="tool" type="button" :aria-label="t('video.bar.markIn')" @click="vs.setTrim(vs.time, vs.trim.end)"><Icon name="mark-in" /></button>
        <button v-tip="{ text: t('video.bar.markOut'), keys: ['O'] }" class="tool" type="button" :aria-label="t('video.bar.markOut')" @click="vs.setTrim(vs.trim.start, vs.time)"><Icon name="mark-out" /></button>
        <span class="tools__sep" aria-hidden="true" />
        <button v-if="vs.clips.length < 2" v-tip="{ text: t('video.bar.add'), hint: t('video.bar.addHint') }" class="tool" type="button" :aria-label="t('video.bar.add')" @click="emit('choose')"><Icon name="plus" /></button>
        <button v-tip="removeLabel" class="tool" type="button" :aria-label="removeLabel" @click="vs.selectedId && vs.remove(vs.selectedId)"><Icon name="x" /></button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { t } from '@/i18n'
import Icon from '../Icon.vue'
import { useVideo } from '@/app/stores/video'
import { bytesParts, formatBytes } from '@/app/output'
import { formatTime } from '@/app/video/plan'
import { useTweened } from '@/app/motion'
import { dragWith } from '@/app/pointer'

const emit = defineEmits<{ (e: 'choose'): void }>()

const vs = useVideo()
const track = ref<HTMLElement | null>(null)
const strip = ref<HTMLCanvasElement | null>(null)
const dragging = ref(false)

const duration = computed(() => vs.info?.duration ?? 0)
const removeLabel = computed(() => (vs.clips.length > 1 ? t('video.bar.remove') : t('video.bar.close')))
const pct = (time: number) => `${duration.value ? (time / duration.value) * 100 : 0}%`

const fresh = computed(() => vs.current)
const afterBytes = computed(() => (vs.current ? vs.made!.size : vs.estimate))
const tweened = useTweened(() => afterBytes.value ?? 0)
const after = computed(() => bytesParts(tweened.value))

/* The filmstrip: the frames tiled across the track, each at the video's own shape. */

function drawStrip() {
  const canvas = strip.value
  const box = track.value
  const frames = vs.strip
  if (!canvas || !box) return
  const dpr = window.devicePixelRatio || 1
  const w = Math.round(box.clientWidth * dpr)
  const h = Math.round(box.clientHeight * dpr)
  if (!w || !h) return
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, w, h)
  const first = frames[0]
  if (!first) return
  const tileW = Math.max(8, (first.width / first.height) * h)
  const tiles = Math.ceil(w / tileW)
  for (let i = 0; i < tiles; i++) {
    const frame = frames[Math.min(frames.length - 1, Math.floor(((i + 0.5) / tiles) * frames.length))]!
    ctx.drawImage(frame, Math.round(i * tileW), 0, Math.ceil(tileW), h)
  }
}

let observer: ResizeObserver | null = null
onMounted(() => {
  observer = new ResizeObserver(() => drawStrip())
  if (track.value) observer.observe(track.value)
})
onBeforeUnmount(() => observer?.disconnect())
watch(() => [vs.strip, track.value] as const, ([, el]) => {
  if (el && observer) observer.observe(el)
  drawStrip()
}, { flush: 'post' })

/* Pointer: press the track to move there and drag to scrub; drag a handle to set the part to keep. */

function timeAt(clientX: number): number {
  const rect = track.value!.getBoundingClientRect()
  return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * duration.value
}

function onTrackDown(event: PointerEvent) {
  if (event.button !== 0 || !track.value) return
  event.preventDefault()
  vs.playing = false
  vs.seek(timeAt(event.clientX))
  dragging.value = true
  dragWith(track.value, event.pointerId, e => vs.seek(timeAt(e.clientX)), () => { dragging.value = false })
}

function startHandle(event: PointerEvent, which: 'start' | 'end') {
  if (event.button !== 0) return
  event.preventDefault()
  vs.playing = false
  dragging.value = true
  const move = (e: PointerEvent) => {
    const at = timeAt(e.clientX)
    if (which === 'start') vs.setTrim(at, vs.trim.end)
    else vs.setTrim(vs.trim.start, at)
    // Show the frame at the cut while dragging it.
    vs.seek(which === 'start' ? vs.trim.start : vs.trim.end)
  }
  move(event)
  dragWith(event.currentTarget as HTMLElement, event.pointerId, move, () => { dragging.value = false })
}

function onHandleKey(event: KeyboardEvent, which: 'start' | 'end') {
  const step = event.shiftKey ? 1 : 0.1
  const delta = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? step : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -step : 0
  if (!delta) return
  event.preventDefault()
  event.stopPropagation()
  if (which === 'start') vs.setTrim(vs.trim.start + delta, vs.trim.end)
  else vs.setTrim(vs.trim.start, vs.trim.end + delta)
  vs.seek(which === 'start' ? vs.trim.start : vs.trim.end)
}

function onPlayheadKey(event: KeyboardEvent) {
  const step = event.shiftKey ? 5 : 1
  let next: number | null = null
  if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = vs.time + step
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = vs.time - step
  else if (event.key === 'Home') next = vs.trim.start
  else if (event.key === 'End') next = vs.trim.end
  if (next === null) return
  event.preventDefault()
  event.stopPropagation()
  vs.playing = false
  vs.seek(next)
}
</script>

<style scoped>
.vbar {
  display: grid;
  gap: 12px;
}

/* The film keeps its handles' width clear on each side; the gap is the room beyond them. */
.transport {
  display: flex;
  align-items: center;
  gap: 10px;
}

.play {
  flex: none;
  justify-content: center;
  width: 48px;
  height: 48px;
  padding: 0;
}

.play svg {
  width: 20px;
  height: 20px;
}

/* The timeline is a slot in the body, with the film in it. */
.timeline {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 48px;
  /* The handles sit just outside the film, so it keeps their width clear on both sides. */
  margin-inline: 14px;
  border-radius: 8px;
  background: var(--body-lo);
  box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.2), 0 1px 0 var(--hl);
  cursor: pointer;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.timeline.is-dragging {
  cursor: ew-resize;
}

.timeline__strip {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: 8px;
  opacity: 0.92;
}

/* What's cut away sits under a dark veil. */
.timeline__shade {
  position: absolute;
  top: 0;
  bottom: 0;
  background: rgb(10 11 10 / 0.62);
  pointer-events: none;
}

.timeline__shade:first-of-type {
  border-radius: 8px 0 0 8px;
}

.timeline__shade:nth-of-type(2) {
  border-radius: 0 8px 8px 0;
}

/* The part to keep, framed top and bottom between the handles. */
.timeline__keep {
  position: absolute;
  top: 0;
  bottom: 0;
  border-top: 2px solid transparent;
  border-bottom: 2px solid transparent;
  pointer-events: none;
  transition: border-color 160ms;
}

.timeline__keep.is-trimmed {
  border-color: var(--screen-ink);
}

.handle {
  position: absolute;
  top: -3px;
  bottom: -3px;
  z-index: 2;
  display: grid;
  place-items: center;
  width: 14px;
  border-radius: 5px;
  background: var(--screen-ink);
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.45);
  cursor: ew-resize;
  touch-action: none;
  transition: transform 160ms var(--spring);
}

.handle--start {
  transform: translateX(-100%);
  border-radius: 5px 2px 2px 5px;
}

.handle--end {
  border-radius: 2px 5px 5px 2px;
}

.handle:hover .handle__grip,
.handle:focus-visible .handle__grip {
  background: #161716;
}

.handle__grip {
  width: 2px;
  height: 14px;
  border-radius: 1px;
  background: #6b6c66;
  transition: background-color 150ms;
}

.playhead {
  position: absolute;
  top: -5px;
  bottom: -5px;
  z-index: 3;
  width: 2px;
  margin-left: -1px;
  border-radius: 1px;
  background: var(--led);
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.35), 0 0 8px color-mix(in srgb, var(--led) 60%, transparent);
  pointer-events: none;
}

.playhead:focus-visible {
  outline: 2px solid var(--ink);
  outline-offset: 2px;
}

.clock {
  flex: none;
  min-width: 7.6em;
  font-size: 13px;
  color: var(--ink-3);
  text-align: right;
}

.clock b {
  font-weight: 550;
  color: var(--ink);
}

.info {
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 0;
}

.info__text {
  display: flex;
  align-items: baseline;
  gap: 12px;
  flex: 1;
  min-width: 0;
  font-size: 13.5px;
}

.info__name {
  overflow: hidden;
  font-weight: 550;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.info__sizes {
  flex: none;
  color: var(--ink-2);
}

.info__sizes strong {
  font-weight: 600;
  color: var(--ink);
}

.approx {
  margin-right: 2px;
  font-weight: 400;
  color: var(--ink-3);
}

.arrow {
  margin: 0 3px;
  color: var(--ink-3);
}

.pending {
  color: var(--ink-3);
}

.info__trim {
  flex: none;
  color: var(--ink-2);
}

.info__reset {
  margin-left: 6px;
  padding: 2px 6px;
  border-radius: 5px;
  color: var(--ink-2);
  text-decoration: underline;
  text-underline-offset: 2px;
  text-decoration-color: var(--line-strong);
}

.info__reset:hover {
  color: var(--ink);
}

.tools {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-right: -6px;
}

.tools__sep {
  width: 1px;
  height: 18px;
  margin: 0 6px;
  background: var(--line-strong);
}

@media (pointer: coarse) {
  .tools .tool {
    width: 44px;
    height: 44px;
  }

  .handle {
    width: 18px;
  }

  .timeline {
    margin-inline: 18px;
  }
}

@media (max-width: 900px) {
  .info {
    flex-wrap: wrap;
    gap: 6px 16px;
  }

  .info__text {
    flex-wrap: wrap;
    gap: 2px 12px;
  }

  .info__name {
    flex: 1 1 100%;
  }

  .clock {
    min-width: 0;
  }
}

@media (max-width: 480px) {
  .transport {
    flex-wrap: wrap;
    gap: 10px;
  }

  .timeline {
    order: 3;
    flex: 1 1 100%;
  }

  .clock {
    margin-left: auto;
    font-size: 14px;
  }
}

@media (min-width: 901px) and (max-height: 760px) {
  .vbar {
    gap: 8px;
  }

  .play {
    width: 42px;
    height: 42px;
  }

  .timeline {
    height: 42px;
  }
}
</style>
