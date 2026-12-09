<template>
  <QualityControl
    title-id="vquality-title"
    :modes="modes"
    :mode="mode"
    :sizing="mode === 'size'"
    :quality="vs.settings.quality"
    :disabled="mode === 'copy'"
    :note="soundOnly ? t('video.quality.soundCopyNote') : t('video.quality.copyNote')"
    :describe="describe"
    :target="vs.settings.targetMB"
    unit="MB"
    :targets="TARGETS_MB"
    :target-label="t('video.quality.targetLabel')"
    :target-note="targetNote"
    :format-target="n => `${n} MB`"
    :target-step="1"
    :target-max="10_000"
    @mode="id => vs.updateSettings({ qualityMode: id as VideoQualityMode })"
    @quality="q => vs.updateSettings({ quality: q })"
    @target="mb => vs.updateSettings({ targetMB: mb })"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { t } from '@/i18n'
import QualityControl from '../QualityControl.vue'
import { useVideo } from '@/app/stores/video'
import { TARGETS_MB, canCopySound, encodersAvailable, gifColors, isAnimation, isSoundOnly, soundBitrate, targetRoomy, targetTooSmall, type VideoQualityMode } from '@/app/video/plan'
import { describeVideoQuality, formatRate } from '@/app/video/labels'

const vs = useVideo()

/* A device that can't make any format can still copy the picture into a new file, and only that. */
const encodes = computed(() => encodersAvailable(vs.support).length > 0)
const animated = computed(() => isAnimation(vs.settings.format))
const soundOnly = computed(() => isSoundOnly(vs.settings.format))
/* An animation is made at a quality, never to a size or by copying. Sound alone can be copied when it's AAC. */
const modes = computed(() => animated.value ? [] : soundOnly.value ? [
  { id: 'quality', label: t('quality.level'), hint: t('quality.levelHint') },
  ...(vs.info && canCopySound(vs.info) ? [{ id: 'copy', label: t('video.quality.copy'), hint: t('video.quality.soundCopyHint') }] : [])
] : [
  ...(encodes.value ? [
    { id: 'quality', label: t('quality.level'), hint: t('quality.levelHint') },
    { id: 'size', label: t('quality.fileSize'), hint: t('video.quality.sizeHint') }
  ] : []),
  ...(vs.copyable ? [{ id: 'copy', label: t('video.quality.copy'), hint: t('video.quality.copyHint') }] : [])
])

const mode = computed(() => {
  const m = vs.settings.qualityMode
  if (animated.value) return 'quality'
  if (soundOnly.value) return m === 'copy' && vs.plan?.copy ? 'copy' : 'quality'
  return m === 'copy' && !vs.copyable ? 'quality' : m
})

const describe = (q: number) => {
  if (vs.settings.format === 'gif') return t('video.quality.gifColors', { n: gifColors(q) })
  if (soundOnly.value) return t('video.quality.soundRate', { rate: formatRate(soundBitrate(q)) })
  return describeVideoQuality(q)
}

const targetNote = computed(() => {
  const plan = vs.plan
  if (!vs.info || !plan) return t('video.quality.sizeHint')
  if (targetTooSmall(vs.info, vs.settings, vs.trim, vs.support)) return t('video.quality.tooSmall')
  if (targetRoomy(vs.info, vs.settings, vs.trim, vs.support)) return t('video.quality.roomy')
  return t('video.quality.targetNote', { rate: formatRate(plan.videoBitrate) })
})
</script>
