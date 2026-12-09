<template>
  <div v-if="item" class="result">
    <div class="result__text">
      <span v-tip="item.name.length > 28 ? item.name : null" class="result__name">{{ item.name }}</span>
      <span class="result__sizes num">
        {{ formatBytes(item.size) }}
        <span class="arrow" aria-hidden="true">→</span>
        <span class="sr-only">{{ t('result.to') }}</span>
        <strong v-if="item.result" :class="{ 'is-stale': stale && !item.result.draft }"><span v-if="item.result.draft" class="approx" v-tip="t('result.draft')">≈</span>{{ after.value }}<span class="unit">{{ after.unit }}</span></strong>
        <strong v-else class="pending">{{ item.status === 'working' ? `${Math.round(item.progress * 100)}%` : '…' }}</strong>
      </span>
      <Transition name="delta" mode="out-in">
        <span v-if="item.result" :key="deltaLabel" class="result__delta num" :class="{ 'is-worse': worse, 'is-stale': stale }">{{ deltaLabel }}</span>
      </Transition>
    </div>

    <div class="tools" role="toolbar" :aria-label="t('result.toolbar')">
      <button v-tip="{ text: t('result.rotateLeft'), keys: ['⇧', 'R'] }" ref="rotateLeftButton" class="tool" type="button" :aria-label="t('result.rotateLeft')" @click="rotate(-90)"><Icon name="rotate-left" /></button>
      <button v-tip="{ text: t('result.rotateRight'), keys: ['R'] }" ref="rotateRightButton" class="tool" type="button" :aria-label="t('result.rotateRight')" @click="rotate(90)"><Icon name="rotate-right" /></button>
      <button v-tip="{ text: t('result.mirror'), keys: ['H'] }" class="tool" type="button" :aria-label="t('result.mirrorLabel')" :aria-pressed="item.edits.flipH" ref="mirrorButton" @click="flip('h')"><Icon name="flip-h" /></button>
      <button v-tip="{ text: t('result.flip'), keys: ['V'] }" class="tool" type="button" :aria-label="t('result.flipLabel')" :aria-pressed="item.edits.flipV" ref="flipButton" @click="flip('v')"><Icon name="flip-v" /></button>
      <button
        v-tip="{ text: item.edits.crop ? t('result.changeCrop') : t('result.crop'), keys: ['C'], hint: item.edits.crop ? t('result.croppedTo', { size: cropSize }) : undefined }"
        class="tool"
        type="button"
        :aria-label="t('result.crop')"
        :aria-pressed="cropping || !!item.edits.crop"
        @click="emit('crop')"
      ><Icon name="crop" /></button>
      <div class="adjust-wrap">
        <button
          v-tip="adjusting ? null : { text: t('result.adjust'), keys: ['A'], hint: toneEdited ? t('result.adjusted') : undefined }"
          class="tool"
          type="button"
          :aria-label="t('result.adjustLabel')"
          :aria-pressed="adjusting || toneEdited"
          :aria-expanded="adjusting"
          @click="adjusting = !adjusting"
        >
          <Icon name="adjust" />
          <span v-if="toneEdited && !adjusting" class="tool__dot" aria-hidden="true" />
        </button>
        <Transition name="pop">
          <AdjustPanel v-if="adjusting" :item="item" @close="adjusting = false" />
        </Transition>
      </div>
      <div class="adjust-wrap">
        <button
          v-tip="effecting ? null : { text: t('result.effects'), keys: ['E'], hint: effectLabel || t('result.effectsHint') }"
          class="tool"
          type="button"
          :aria-label="t('result.effects')"
          :aria-pressed="effecting || !!effectLabel"
          :aria-expanded="effecting"
          @click="effecting = !effecting"
        >
          <Icon name="effects" />
          <span v-if="effectLabel && !effecting" class="tool__dot" aria-hidden="true" />
        </button>
        <Transition name="pop">
          <EffectsPanel v-if="effecting" :item="item" @close="effecting = false" />
        </Transition>
      </div>
      <span class="tools__sep" aria-hidden="true" />
      <button
        v-tip="{ text: copied ? t('result.copied') : t('result.copy'), keys: [MOD, 'C'], hint: copied ? undefined : t('result.copyHint') }"
        class="tool"
        :class="{ 'is-saved': copied }"
        type="button"
        :aria-label="t('result.copyLabel')"
        :disabled="!item.result"
        @click="copy"
      >
        <Transition name="swap" mode="out-in">
          <Icon :key="copied ? 'c' : 'copy'" :name="copied ? 'check-small' : 'copy'" />
        </Transition>
      </button>
      <button
        ref="saveButton"
        v-tip="sharing ? null : { text: saved ? t('save.saved') : t('result.downloadName', { name: outputName }), keys: ['D'] }"
        class="tool tool--save"
        :class="{ 'is-saved': saved }"
        type="button"
        :aria-label="sharing ? t('result.shareLabel') : t('result.downloadLabel')"
        :disabled="!item.result || item.status !== 'done'"
        @click="sharing ? share() : download()"
      >
        <Transition name="swap" mode="out-in">
          <Icon :key="saved ? 'check' : sharing ? 'share' : 'download'" :name="saved ? 'check-small' : sharing ? 'share' : 'download'" />
        </Transition>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { t, type MessageKey } from '@/i18n'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import Icon from './Icon.vue'
import AdjustPanel from './AdjustPanel.vue'
import EffectsPanel from './EffectsPanel.vue'
import { specOf } from '@/app/effects'
import { useWorkspace } from '@/app/stores/workspace'
import { bytesParts, editedDimensions, formatBytes, outputFilename, targetFormat } from '@/app/output'
import { hasTone } from '@/app/pixels'
import { flipped, rotated } from '@/app/edits'
import { replay, useTweened } from '@/app/motion'
import { MOD, onCommand } from '@/app/commands'
import { useToastStore } from '@/app/stores/toast'
import { canShare, sharesFiles, shareFiles } from '@/app/share'

defineProps<{ cropping: boolean }>()
const emit = defineEmits<{ (e: 'crop'): void }>()

const ws = useWorkspace()
const item = computed(() => ws.selected)
const adjusting = ref(false)
const effecting = ref(false)
const effectLabel = computed(() => {
  const kind = item.value?.edits.effect?.kind
  return kind && specOf(kind) ? t(`effects.name.${kind}` as MessageKey) : ''
})
// One panel at a time.
watch(adjusting, (on) => { if (on) effecting.value = false })
watch(effecting, (on) => { if (on) adjusting.value = false })
// On a phone the panel docks at the bottom, so bring the picture back up to watch it change.
watch([adjusting, effecting], ([a, e]) => {
  if ((a || e) && window.matchMedia('(max-width: 900px)').matches) {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
})
const saved = ref(false)
const saveButton = ref<HTMLButtonElement | null>(null)
const rotateLeftButton = ref<HTMLButtonElement | null>(null)
const rotateRightButton = ref<HTMLButtonElement | null>(null)
const mirrorButton = ref<HTMLButtonElement | null>(null)
const flipButton = ref<HTMLButtonElement | null>(null)
const toneEdited = computed(() => !!item.value && hasTone(item.value.edits))
const stale = computed(() => !!item.value && item.value.status !== 'done')

const tweenedAfter = useTweened(() => item.value?.result?.size ?? 0)
const after = computed(() => bytesParts(tweenedAfter.value))

const worse = computed(() => !!item.value?.result && item.value.result.size > item.value.size)

const deltaLabel = computed(() => {
  const it = item.value
  if (!it?.result || !it.size) return ''
  const pct = Math.round((1 - it.result.size / it.size) * 100)
  if (pct === 0) return t('change.same')
  return pct > 0 ? t('change.smaller', { n: pct }) : t('change.larger', { n: -pct })
})

const outputName = computed(() => {
  const it = item.value
  if (!it) return ''
  return outputFilename(it.name, it.result?.format ?? targetFormat(it, ws.settings))
})

const cropSize = computed(() => {
  const it = item.value
  const d = it && editedDimensions(it)
  return d ? `${d.width} × ${d.height}` : ''
})

function rotate(delta: 90 | -90) {
  if (!item.value) return
  ws.updateEdits(item.value.id, rotated(item.value.edits, delta))
  const button = delta > 0 ? rotateRightButton : rotateLeftButton
  replay(button.value?.querySelector('svg'), delta > 0 ? 'spin-right' : 'spin-left')
}

function flip(axis: 'h' | 'v') {
  if (!item.value) return
  ws.updateEdits(item.value.id, flipped(item.value.edits, axis))
  const button = axis === 'h' ? mirrorButton : flipButton
  replay(button.value?.querySelector('svg'), axis === 'h' ? 'flip-x' : 'flip-y')
}

const copied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | null = null
async function copy() {
  const it = item.value
  if (!it?.result) return
  const ok = await ws.copyResult(it.id)
  if (!ok) {
    useToastStore().error(t('result.copyFailed'), t('result.copyFailedHint'))
    return
  }
  copied.value = true
  if (copiedTimer) clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => { copied.value = false }, 1400)
}

/* On a phone this image goes to the share sheet, where Save Image puts it in Photos. */
const shareList = computed(() => {
  const it = item.value
  return sharesFiles && it?.result && it.status === 'done' ? ws.readyFiles([it.id]) : []
})
const sharing = computed(() => canShare(shareList.value))

async function share() {
  const outcome = await shareFiles(shareList.value)
  if (outcome === 'failed') {
    useToastStore().error(t('save.shareFailed'), t('save.shareFailedHint'))
    await download()
    return
  }
  if (outcome === 'cancelled') return
  saved.value = true
  if (savedTimer) clearTimeout(savedTimer)
  savedTimer = setTimeout(() => { saved.value = false }, 1600)
}

let savedTimer: ReturnType<typeof setTimeout> | null = null
async function download() {
  const it = item.value
  if (!it?.result || it.status !== 'done') return
  replay(saveButton.value?.querySelector('svg'), 'drop-down')
  await ws.downloadOne(it.id)
  saved.value = true
  if (savedTimer) clearTimeout(savedTimer)
  savedTimer = setTimeout(() => { saved.value = false }, 1600)
}

onCommand((name) => {
  if (name === 'rotate-left') rotate(-90)
  else if (name === 'rotate-right') rotate(90)
  else if (name === 'flip-h') flip('h')
  else if (name === 'flip-v') flip('v')
  else if (name === 'adjust') adjusting.value = !adjusting.value
  else if (name === 'effects') effecting.value = !effecting.value
  else if (name === 'download-one') void download()
  else if (name === 'copy') void copy()
})

watch(() => item.value?.id, () => {
  adjusting.value = false
  effecting.value = false
  saved.value = false
})

onBeforeUnmount(() => {
  if (copiedTimer) clearTimeout(copiedTimer)
  if (savedTimer) clearTimeout(savedTimer)
})
</script>

<style scoped>
.result {
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 0;
  padding: 0 0 0 4px;
}

.result__text {
  display: flex;
  align-items: baseline;
  gap: 14px;
  min-width: 0;
}

.result__name {
  overflow: hidden;
  font-weight: 550;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.result__sizes {
  flex: none;
  color: var(--ink-2);
  white-space: nowrap;
}

.result__sizes strong {
  font-weight: 550;
  color: var(--ink);
  transition: opacity 200ms;
}

.result__sizes strong.is-stale {
  opacity: 0.5;
}

.approx {
  margin-right: 1px;
  color: var(--ink-3);
}

.result__sizes .pending {
  color: var(--ink-3);
}

.arrow {
  margin: 0 2px;
  color: var(--ink-3);
}

.result__delta {
  flex: none;
  font-weight: 600;
  color: var(--good);
  white-space: nowrap;
  transition: opacity 200ms;
}

.result__delta.is-worse {
  color: var(--bad);
}

.result__delta.is-stale {
  opacity: 0.45;
}

.delta-enter-active,
.delta-leave-active {
  transition: opacity 140ms, transform 200ms var(--ease);
}

.delta-enter-from {
  opacity: 0;
  transform: translateY(4px);
}

.delta-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.tools {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: auto;
}

.tools__sep {
  width: 1px;
  height: 18px;
  margin: 0 6px;
  background: var(--line-strong);
}

.tool {
  position: relative;
}

.tool__dot {
  position: absolute;
  top: 5px;
  right: 5px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--led);
  box-shadow: 0 0 4px var(--led);
}

.tool.is-saved {
  color: var(--good);
}

.adjust-wrap {
  position: relative;
}

.pop-enter-active,
.pop-leave-active {
  transition: opacity 140ms, transform 220ms var(--spring);
}

.pop-enter-from,
.pop-leave-to {
  opacity: 0;
  transform: translateY(6px) scale(0.98);
}

@media (max-width: 900px) {
  .result {
    flex-wrap: wrap;
    gap: 6px 12px;
  }

  .result__text {
    flex-wrap: wrap;
    row-gap: 2px;
  }

  .tools {
    width: 100%;
    margin-left: -6px;
  }
}

/* Under a finger the keys spread across the row and grow to a thumb's size. */
@media (max-width: 900px) and (pointer: coarse) {
  .tools {
    justify-content: space-between;
    width: calc(100% + 12px);
  }

  .tool,
  .adjust-wrap {
    flex: 1 1 0;
    max-width: 48px;
  }

  .tool {
    width: auto;
    height: 44px;
  }

  .adjust-wrap .tool {
    width: 100%;
  }
}
</style>
