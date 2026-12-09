<template>
  <QualityControl
    title-id="vquality-title"
    :modes="modes"
    :mode="mode"
    :sizing="mode === 'size'"
    :quality="vs.settings.quality"
    :disabled="mode === 'copy'"
    :note="t('video.quality.copyNote')"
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
import { TARGETS_MB, encodersAvailable, gifColors, isAnimation, targetRoomy, targetTooSmall, type VideoQualityMode } from '@/app/video/plan'
import { describeVideoQuality, formatRate } from '@/app/video/labels'

const vs = useVideo()

/* A device that can't make any format can still copy the picture into a new file, and only that. */
const encodes = computed(() => encodersAvailable(vs.support).length > 0)
const animated = computed(() => isAnimation(vs.settings.format))
/* An animation is made at a quality, never to a size or by copying. */
const modes = computed(() => animated.value ? [] : [
  ...(encodes.value ? [
    { id: 'quality', label: t('quality.level'), hint: t('quality.levelHint') },
    { id: 'size', label: t('quality.fileSize'), hint: t('video.quality.sizeHint') }
  ] : []),
  ...(vs.copyable ? [{ id: 'copy', label: t('video.quality.copy'), hint: t('video.quality.copyHint') }] : [])
])

const mode = computed(() => (animated.value || (vs.settings.qualityMode === 'copy' && !vs.copyable) ? 'quality' : vs.settings.qualityMode))

const describe = (q: number) => (vs.settings.format === 'gif' ? t('video.quality.gifColors', { n: gifColors(q) }) : describeVideoQuality(q))

const targetNote = computed(() => {
  const plan = vs.plan
  if (!vs.info || !plan) return t('video.quality.sizeHint')
  if (targetTooSmall(vs.info, vs.settings, vs.trim, vs.support)) return t('video.quality.tooSmall')
  if (targetRoomy(vs.info, vs.settings, vs.trim, vs.support)) return t('video.quality.roomy')
  return t('video.quality.targetNote', { rate: formatRate(plan.videoBitrate) })
})
</script>
