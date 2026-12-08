<template>
  <section class="shift-panel" aria-label="Download">
    <template v-if="ws.items.length">
      <!-- A picture of the totals; its segments are a mouse shortcut to the same choice as the tray. -->
      <div class="meter" aria-hidden="true">
        <span class="meter__saved" :style="{ left: `${usedPct}%` }" />
        <i
          v-for="seg in segments"
          :key="seg.id"
          v-tip="{ text: seg.name, hint: seg.label }"
          :class="{ 'is-selected': seg.selected }"
          :style="{ width: `${seg.width}%` }"
          @click="ws.select(seg.id)"
        />
        <b class="num">{{ formatBytes(ws.totals.before || beforeAll) }} before</b>
      </div>

      <div class="total">
        <div class="total__big num">
          <template v-if="ws.totals.done">{{ afterParts.value }}<small>{{ afterParts.unit }}</small></template>
          <template v-else>—</template>
        </div>
        <div class="total__of num">
          <b v-if="ws.totals.done" :class="{ 'is-worse': ws.totals.after > ws.totals.before }">{{ deltaLabel }}</b>
          <br />
          <span>{{ progressLabel }}</span>
        </div>
      </div>

      <button
        v-tip="{ text: ready > 1 ? 'Download all as a zip' : 'Download', keys: [MOD, 'S'] }"
        class="shift"
        :class="{ 'is-down': pressed, 'is-saved': saved }"
        type="button"
        :disabled="!ready || ws.zipping"
        @click="download"
      >
        <Transition name="swap" mode="out-in">
          <Icon :key="saved ? 'check' : 'download'" :name="saved ? 'check' : 'download'" class="shift__icon" />
        </Transition>
        <span class="shift__what">
          <b>{{ ws.zipping ? 'Packing…' : saved ? 'Saved' : ready > 1 ? 'Download all' : 'Download' }}</b>
          <span class="num">{{ saved ? savedLabel : subLabel }}</span>
        </span>
        <kbd class="shift__kbd">{{ chord('S') }}</kbd>
      </button>
    </template>

    <p class="private">
      <Icon name="lock" />
      Processed on this device. Nothing is uploaded.
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import Icon from './Icon.vue'
import { useWorkspace } from '@/app/stores/workspace'
import { bytesParts, formatBytes } from '@/app/output'
import { useTweened } from '@/app/motion'
import { MOD, chord, onCommand } from '@/app/commands'

const ws = useWorkspace()
const pressed = ref(false)
const saved = ref(false)
const savedLabel = ref('')

const beforeAll = computed(() => ws.items.reduce((sum, i) => sum + i.size, 0))
const ready = computed(() => ws.items.filter(i => i.status === 'done').length)

/* The bar is every original together; each segment is one image after converting. */
const segments = computed(() => {
  const total = beforeAll.value || 1
  return ws.items.filter(i => i.result).map(i => ({
    id: i.id,
    selected: i.id === ws.selected?.id,
    name: i.name,
    label: `${formatBytes(i.size)} → ${formatBytes(i.result!.size)}`,
    width: Math.min(100, (i.result!.size / total) * 100)
  }))
})

const usedPct = computed(() => Math.min(100, segments.value.reduce((sum, s) => sum + s.width, 0)))

const tweenedAfter = useTweened(() => ws.totals.after, 500)
const afterParts = computed(() => bytesParts(tweenedAfter.value))

const deltaLabel = computed(() => {
  const { before, after } = ws.totals
  if (!before) return ''
  const pct = Math.round((1 - after / before) * 100)
  return pct >= 0 ? `${pct}% smaller` : `${-pct}% larger`
})

const progressLabel = computed(() => {
  const n = ws.items.length
  const { pending, failed } = ws.totals
  if (pending) return `${n - pending} of ${n} ready`
  if (failed) return `${failed} couldn’t convert`
  return n === 1 ? 'for 1 image' : `across ${n} images`
})

const subLabel = computed(() => {
  if (ready.value <= 1) return ready.value ? 'as a single file' : 'Nothing ready yet'
  return `${ready.value} images as a zip`
})

let savedTimer: ReturnType<typeof setTimeout> | null = null
let pressTimer: ReturnType<typeof setTimeout> | null = null
async function download() {
  if (!ready.value || ws.zipping) return
  const count = ready.value
  await ws.downloadAll()
  savedLabel.value = count > 1 ? `${count} images in your downloads` : 'In your downloads'
  saved.value = true
  if (savedTimer) clearTimeout(savedTimer)
  savedTimer = setTimeout(() => { saved.value = false }, 1800)
}

/* The shortcut presses the key down for a moment, so it's clear what happened. */
onCommand((name) => {
  if (name !== 'download-all' || !ready.value || ws.zipping) return
  pressed.value = true
  if (pressTimer) clearTimeout(pressTimer)
  pressTimer = setTimeout(() => { pressed.value = false }, 140)
  void download()
})

onBeforeUnmount(() => {
  if (savedTimer) clearTimeout(savedTimer)
  if (pressTimer) clearTimeout(pressTimer)
})
</script>

<style scoped>
.meter {
  position: relative;
  display: flex;
  height: 34px;
  margin-bottom: 18px;
  overflow: hidden;
  border-radius: 6px;
  background: var(--body-lo);
  box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.14);
}

.meter i {
  display: block;
  flex: none;
  height: 100%;
  background: var(--ink-2);
  border-right: 1px solid var(--body-lo);
  transition: width 500ms var(--ease), background-color 200ms;
}

.meter i.is-selected {
  background: var(--ink);
}

.meter i:hover {
  background: var(--ink);
  cursor: pointer;
}

/* A hairline marks where the converted files end. */
.meter__saved {
  position: absolute;
  top: 6px;
  bottom: 6px;
  width: 1px;
  background: var(--ink-3);
  opacity: 0.5;
  transition: left 500ms var(--ease);
  pointer-events: none;
}

.meter b {
  position: absolute;
  top: 50%;
  right: 9px;
  transform: translateY(-50%);
  font-size: 11.5px;
  font-weight: 500;
  color: var(--ink-2);
}

.total {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 12px;
}

.total__big {
  font-size: 30px;
  font-weight: 550;
  font-stretch: 82%;
  letter-spacing: -0.02em;
  line-height: 1;
}

.total__big small {
  margin-left: 4px;
  font-size: 15px;
  font-weight: 450;
  color: var(--ink-2);
}

.total__of {
  font-size: 12.5px;
  color: var(--ink-2);
  text-align: right;
}

.total__of b {
  font-weight: 600;
  color: var(--good);
}

.total__of b.is-worse {
  color: var(--bad);
}

.shift {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  height: 64px;
  padding: 0 18px;
  border-radius: 12px;
  color: var(--on-signal);
  background: var(--signal);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.16),
    0 3px 0 var(--signal-press),
    0 8px 16px -8px var(--shadow);
  transition: transform 80ms var(--ease), box-shadow 80ms var(--ease), opacity 200ms;
}

.shift:active:not(:disabled),
.shift.is-down {
  transform: translateY(3px);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.1), 0 0 0 var(--signal-press), 0 2px 6px -4px var(--shadow);
}

.shift:disabled {
  opacity: 0.45;
}

.shift.is-saved .shift__icon {
  color: var(--led);
}

.shift__icon {
  width: 22px;
  height: 22px;
  flex: none;
}

.shift__what {
  text-align: left;
}

.shift__what b {
  display: block;
  font-size: 16px;
  font-weight: 600;
}

.shift__what span {
  font-size: 12.5px;
  opacity: 0.75;
}

.shift__kbd {
  margin-left: auto;
  padding: 3px 7px;
  border-radius: 5px;
  font: inherit;
  font-size: 12px;
  background: color-mix(in srgb, var(--on-signal) 12%, transparent);
}

.private {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 14px;
  font-size: 12px;
  color: var(--ink-2);
}

.private svg {
  width: 14px;
  height: 14px;
  flex: none;
}

@media (min-width: 901px) and (max-height: 940px) {
  .meter {
    display: none;
  }

  .shift {
    height: 56px;
  }
}

@media (min-width: 901px) and (max-height: 820px) {
  .private {
    display: none;
  }
}

@media (min-width: 901px) and (max-height: 680px) {
  .total {
    display: none;
  }
}

@media (max-width: 900px) {
  .meter,
  .total,
  .private,
  .shift__kbd {
    display: none;
  }
}
</style>
