<template>
  <QualityControl
    title-id="quality-title"
    :modes="formatLossless ? [] : modes"
    :mode="mode"
    :sizing="mode === 'size' && !formatLossless"
    :quality="ws.settings.quality"
    :disabled="disabled"
    :note="losslessNote"
    :describe="describeQuality"
    :target="ws.settings.targetKB"
    unit="KB"
    :targets="TARGETS"
    :target-label="t('quality.targetLabel')"
    :target-note="targetNote"
    :format-target="kb => (kb >= 1000 ? `${formatNumber(kb / 1000)} MB` : `${kb} KB`)"
    :target-step="10"
    :target-max="100_000"
    @mode="id => ws.updateSettings({ qualityMode: id as QualityMode })"
    @quality="q => ws.updateSettings({ quality: q })"
    @target="kb => ws.updateSettings({ targetKB: kb })"
  />
</template>

<script setup lang="ts">
import { formatNumber, t } from '@/i18n'
import { computed } from 'vue'
import QualityControl from './QualityControl.vue'
import { useWorkspace } from '@/app/stores/workspace'
import { MAX_SIZE_Q } from '@/workers/sizeSearch'
import { FORMAT_LABEL, LOSSLESS_CAPABLE, describeQuality, formatBytes, isLossless, targetFormat } from '@/app/output'
import type { QualityMode } from '@/app/types'

const ws = useWorkspace()

/** The output format is lossless by nature (PNG, TIFF…): there is nothing to set. */
const formatLossless = computed(() => {
  const f = ws.settings.format
  if (f === 'original') {
    return ws.items.length > 0 && ws.items.every(i => isLossless(targetFormat(i, ws.settings)))
  }
  return isLossless(f)
})

const canLossless = computed(() => {
  const f = ws.settings.format
  return f !== 'original' && LOSSLESS_CAPABLE.has(f)
})

const modes = computed(() => [
  { id: 'quality' as const, label: t('quality.level'), hint: t('quality.levelHint') },
  { id: 'size' as const, label: t('quality.fileSize'), hint: t('quality.fileSizeHint') },
  ...(canLossless.value ? [{ id: 'lossless' as const, label: t('quality.lossless'), hint: t('quality.losslessHint') }] : [])
])

const mode = computed(() => {
  const m = ws.settings.qualityMode
  return m === 'lossless' && !canLossless.value ? 'quality' : m
})

const disabled = computed(() => formatLossless.value || mode.value === 'lossless')

const losslessNote = computed(() => {
  if (mode.value === 'lossless') return t('quality.losslessNote')
  const f = ws.settings.format
  return f === 'original' ? t('quality.theseKeep') : t('quality.formatKeeps', { format: FORMAT_LABEL[f]! })
})

const TARGETS = [100, 250, 500, 1000]

/* Always one short line: a note that wraps would push everything below it around. */
const targetNote = computed(() => {
  const it = ws.selected
  const r = it?.result
  if (!it || !r || r.quality === null) return t('quality.targetDefault')
  const size = `${r.draft ? '≈ ' : ''}${formatBytes(r.size)}`
  if (r.size > ws.settings.targetKB * 1000) return t('quality.cantFit', { size })
  if (r.quality >= MAX_SIZE_Q) return t('quality.fitsEasily', { size })
  return t('quality.fits', { q: r.quality, size })
})
</script>
