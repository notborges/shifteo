<template>
  <section class="shift-panel" :aria-label="t('video.save.export')">
    <template v-if="vs.ready.length">
      <!-- The original's size as the whole bar; the lit part is what the export will weigh. -->
      <div class="meter" aria-hidden="true">
        <i :class="{ 'is-estimate': !allMade }" :style="{ width: `${fill}%` }" />
        <b class="num">{{ t('save.before', { size: formatBytes(vs.totals.before) }) }}</b>
      </div>

      <div class="total">
        <div class="total__big num">
          <template v-if="shownBytes !== null"><span v-if="!allMade" class="approx">≈</span>{{ parts.value }}<small>{{ parts.unit }}</small></template>
          <template v-else>—</template>
        </div>
        <div class="total__of num">
          <b v-if="shownBytes !== null" :class="{ 'is-worse': shownBytes > vs.totals.before }">{{ changeLabel }}</b>
          <br />
          <span>{{ lengthLabel }}</span>
        </div>
      </div>

      <div class="actions">
        <button
          v-tip="busy || sharing ? null : { text: buttonTitle, keys: [MOD, 'S'] }"
          class="shift"
          :class="{ 'is-down': pressed, 'is-saved': saved, 'is-running': busy }"
          type="button"
          :disabled="!canPress"
          :aria-live="busy ? 'polite' : undefined"
          @click="press"
        >
          <span v-if="busy" class="shift__fill" :style="{ transform: `scaleX(${running ? vs.progress : vs.zipProgress})` }" aria-hidden="true" />
          <Transition name="swap" mode="out-in">
            <Icon :key="icon" :name="icon" class="shift__icon" />
          </Transition>
          <span class="shift__what">
            <b class="num">{{ buttonTitle }}</b>
            <span class="num">{{ buttonSub }}</span>
          </span>
          <kbd v-if="!busy && !sharing" class="shift__kbd">{{ chord('S') }}</kbd>
        </button>
        <button
          v-if="running"
          v-tip="t('video.save.cancel')"
          class="shift-alt"
          type="button"
          :aria-label="t('video.save.cancelLabel')"
          @click="vs.cancelExport()"
        ><Icon name="x" /></button>
        <button
          v-else-if="sharing"
          class="shift-alt"
          type="button"
          :aria-label="t('save.download')"
          :disabled="vs.zipping"
          @click="download"
        ><Icon name="download" /></button>
      </div>
    </template>

    <p class="private">
      <Icon name="lock" />
      {{ running && touch ? t('video.save.keepOpen') : t('save.private') }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { t } from '@/i18n'
import Icon from '../Icon.vue'
import { useVideo } from '@/app/stores/video'
import { bytesParts, formatBytes } from '@/app/output'
import { formatTime, isExtra } from '@/app/video/plan'
import { formatLabel } from '@/app/video/labels'
import { useTweened } from '@/app/motion'
import { MOD, chord, onCommand } from '@/app/commands'
import { canShare, sharesFiles, shareFiles } from '@/app/share'
import { useToastStore } from '@/app/stores/toast'

const vs = useVideo()
const pressed = ref(false)
const saved = ref(false)
const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

const running = computed(() => vs.exportStatus === 'running')
/** Exporting, or packing the exports into one ZIP: the key is pressed in and fills either way. */
const busy = computed(() => running.value || vs.zipping)
const many = computed(() => vs.exportable.length > 1)
/** Every clip's export matches the settings on screen. */
const allMade = computed(() => vs.pending.length === 0 && vs.finished.length > 0)
const madeFiles = computed(() => (allMade.value ? vs.finished.map(c => c.made!.file) : []))
const formatName = computed(() => formatLabel(vs.settings.format))

const shownBytes = computed(() => vs.totals.after)
const tweened = useTweened(() => shownBytes.value ?? 0, 500)
const parts = computed(() => bytesParts(tweened.value))
const fill = computed(() => (vs.totals.before && shownBytes.value !== null ? Math.min(100, (shownBytes.value / vs.totals.before) * 100) : 0))

const changeLabel = computed(() => {
  const before = vs.totals.before
  const after = shownBytes.value ?? 0
  if (!before) return ''
  const pct = Math.round((1 - after / before) * 100)
  if (pct === 0) return t('change.same')
  return pct > 0 ? t('change.smaller', { n: pct }) : t('change.larger', { n: -pct })
})

const lengthLabel = computed(() => {
  if (many.value) return t('video.save.clips', { n: vs.exportable.length, length: formatTime(vs.totals.length) })
  const length = vs.trim.end - vs.trim.start
  return vs.trimmed ? t('video.bar.trimmed', { length: formatTime(length) }) : formatTime(length)
})

/* On a phone the finished videos go to the share sheet, where Save Video puts them in Photos. */
const shareList = computed(() => (sharesFiles ? madeFiles.value : []))
const sharing = computed(() => canShare(shareList.value))

/* Time left, from how long the done part took. Shown once there's enough to go on. */
const now = ref(performance.now())
const clock = setInterval(() => { if (running.value) now.value = performance.now() }, 500)
onBeforeUnmount(() => clearInterval(clock))
const timeLeft = computed(() => {
  const p = vs.progress
  const spent = (now.value - vs.startedAt) / 1000
  if (p < 0.03 || spent < 1.5) return null
  return Math.max(1, Math.round((spent * (1 - p)) / p))
})

const icon = computed(() => {
  if (running.value) return 'film'
  if (vs.zipping) return 'download'
  if (saved.value) return 'check'
  if (allMade.value) return sharing.value ? 'share' : 'download'
  return 'film'
})

/** A clip still to export has been exported before, with other settings. */
const again = computed(() => vs.pending.some(c => c.made))

const buttonTitle = computed(() => {
  const pct = Math.floor(vs.progress * 100)
  if (running.value) {
    if (vs.retrying) return t('video.save.retrying', { n: pct })
    return vs.run.total > 1 ? t('video.save.exportingOf', { i: vs.run.index, n: vs.run.total, pct }) : t('video.save.exporting', { n: pct })
  }
  if (vs.zipping) return t('save.packing', { n: Math.floor(vs.zipProgress * 100) })
  if (saved.value) return t('video.save.saved')
  if (allMade.value) {
    if (many.value) return sharing.value ? t('video.save.shareAll') : t('video.save.downloadAll')
    return sharing.value ? t('video.save.share') : t('video.save.ready')
  }
  if (vs.pending.length > 1) {
    return isExtra(vs.settings.format)
      ? t('video.save.exportNAs', { n: vs.pending.length, format: formatName.value })
      : t('video.save.exportN', { n: vs.pending.length })
  }
  if (again.value) return t('video.save.again')
  return isExtra(vs.settings.format) ? t('video.save.exportAs', { format: formatName.value }) : t('video.save.export')
})

const buttonSub = computed(() => {
  if (running.value) {
    if (vs.retrying) return t('video.save.retryingSub')
    return timeLeft.value ? t('video.save.left', { time: formatTime(timeLeft.value) }) : t('video.save.starting')
  }
  if (vs.zipping) return t('save.packingSub')
  if (allMade.value) {
    const size = formatBytes(vs.totals.after ?? 0)
    return many.value ? t('video.save.allSub', { n: madeFiles.value.length, size }) : t('video.save.readySub', { size, change: changeLabel.value })
  }
  if (!vs.exportable.length) return t('video.sound.none')
  if (vs.silent.length && vs.pending.length) return t('video.save.silentSkipped', { n: vs.silent.length })
  if (again.value && vs.pending.length === 1) return t('video.save.againSub')
  const estimate = vs.pendingEstimate
  return estimate !== null
    ? t('video.save.exportSub', { size: `≈ ${formatBytes(estimate)}`, format: formatName.value })
    : t('video.save.exportSubUnknown', { format: formatName.value })
})

const canPress = computed(() => vs.exportable.length > 0 && !busy.value)

let savedTimer: ReturnType<typeof setTimeout> | null = null
function flashSaved() {
  saved.value = true
  if (savedTimer) clearTimeout(savedTimer)
  savedTimer = setTimeout(() => { saved.value = false }, 1800)
}

async function download() {
  if (vs.zipping) return
  await vs.downloadAll()
  flashSaved()
}

async function press() {
  if (!canPress.value) return
  if (!allMade.value) {
    await vs.exportVideo()
    return
  }
  if (!sharing.value) return download()
  const outcome = await shareFiles(shareList.value)
  if (outcome === 'failed') {
    useToastStore().error(t('save.shareFailed'), t('save.shareFailedHint'))
    return download()
  }
  if (outcome === 'shared') flashSaved()
}

/* ⌘S exports, or saves what's been exported. */
let pressTimer: ReturnType<typeof setTimeout> | null = null
onCommand((name) => {
  if (name !== 'download-all' || !canPress.value) return
  pressed.value = true
  if (pressTimer) clearTimeout(pressTimer)
  pressTimer = setTimeout(() => { pressed.value = false }, 140)
  void press()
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
  background: var(--ink);
  transition: width 500ms var(--ease), background-color 200ms;
}

/* Not made yet: drawn as a hatch, an estimate rather than a fact. */
.meter i.is-estimate {
  background: repeating-linear-gradient(-45deg, var(--ink-2) 0 3px, color-mix(in srgb, var(--ink-2) 55%, transparent) 3px 6px);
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

.total__big .approx {
  margin-right: 3px;
  font-weight: 400;
  color: var(--ink-3);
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

.actions {
  display: flex;
  gap: 10px;
}

.shift {
  position: relative;
  flex: 1;
  min-width: 0;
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

/* While it runs the key stays pressed in, and fills from the left like a gauge. */
.shift.is-running {
  transform: translateY(3px);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.1), 0 0 0 var(--signal-press), 0 2px 6px -4px var(--shadow);
  cursor: default;
}

.shift:disabled:not(.is-running) {
  opacity: 0.45;
}

.shift__fill {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--on-signal) 14%, transparent);
  transform-origin: 0 50%;
  transition: transform 300ms linear;
}

.shift > :not(.shift__fill) {
  position: relative;
}

.shift-alt {
  display: grid;
  place-items: center;
  flex: none;
  width: 64px;
  border-radius: 12px;
  color: var(--ink);
  background: var(--cap);
  box-shadow: inset 0 1px 0 var(--hl), 0 0 0 0.5px var(--cap-seam), 0 3px 0 var(--cap-skirt), 0 4px 6px var(--cap-drop);
  transition: transform 80ms var(--ease), box-shadow 80ms var(--ease);
}

.shift-alt:active:not(:disabled) {
  transform: translateY(3px);
  box-shadow: inset 0 1px 0 var(--hl), 0 0 0 0.5px var(--cap-seam);
}

.shift-alt svg {
  width: 22px;
  height: 22px;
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
  min-width: 0;
  text-align: left;
}

.shift__what b {
  display: block;
  font-size: 16px;
  font-weight: 600;
}

.shift__what span {
  display: block;
  overflow: hidden;
  font-size: 12.5px;
  white-space: nowrap;
  text-overflow: ellipsis;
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
  .shift__kbd {
    display: none;
  }

  /* On a phone the note only shows while exporting: keeping the page open matters then. */
  .private {
    display: none;
  }

  .shift-panel:has(.is-running) .private {
    display: flex;
    margin-top: 10px;
  }
}
</style>
