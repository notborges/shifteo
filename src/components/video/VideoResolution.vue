<template>
  <section aria-labelledby="vres-title">
    <header class="group__head">
      <h2 id="vres-title" class="group__title">{{ t('video.resolution.title') }}</h2>
      <span class="group__aside num">{{ dims }}</span>
    </header>

    <div class="switch" :class="{ 'is-off': copying }" role="radiogroup" aria-labelledby="vres-title" :style="{ '--i': index, '--n': RESOLUTIONS.length }">
      <span class="switch__thumb" aria-hidden="true" />
      <button
        v-for="r in RESOLUTIONS"
        :key="r"
        v-tip="{ text: label(r), hint: makes(r) ? t(`video.resolution.hint.${r}`) : t('video.resolution.tooBig', { format: formatLabel(vs.settings.format) }) }"
        type="button"
        role="radio"
        class="num"
        :aria-checked="current === r"
        :aria-disabled="(!copying && fits(r) && !makes(r)) || undefined"
        :disabled="copying || (r !== 'original' && !fits(r))"
        @click="makes(r) && vs.updateSettings({ resolution: r })"
      >{{ label(r) }}</button>
    </div>
    <p class="note" :class="{ 'is-said': !copying && vs.capped }">{{ resolutionNote }}</p>
  </section>

  <section class="sound" aria-labelledby="vsound-title">
    <header class="group__head">
      <h2 id="vsound-title" class="group__title">{{ t('video.sound.title') }}</h2>
      <span class="group__aside">{{ audioLabel }}</span>
    </header>
    <div class="sound__row">
      <div class="switch switch--two" role="radiogroup" aria-labelledby="vsound-title" :style="{ '--i': on ? 0 : 1, '--n': 2 }">
        <span v-if="hasSound" class="switch__thumb" aria-hidden="true" />
        <button type="button" role="radio" :aria-checked="on" :disabled="!hasSound" @click="vs.updateSettings({ sound: true })">
          <Icon name="speaker" />{{ t('video.sound.keep') }}
        </button>
        <button type="button" role="radio" :aria-checked="!on && hasSound" :disabled="!hasSound" @click="vs.updateSettings({ sound: false })">
          <Icon name="speaker-off" />{{ t('video.sound.mute') }}
        </button>
      </div>
    </div>
    <p class="note" :class="{ 'is-warn': soundWarn, 'is-said': vs.plan?.audioReason === 'opus-in-mp4' }">{{ soundNote }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { t } from '@/i18n'
import Icon from '../Icon.vue'
import { useVideo } from '@/app/stores/video'
import { RESOLUTIONS, type Resolution } from '@/app/video/plan'
import { codecLabel, formatLabel } from '@/app/video/labels'

const vs = useVideo()

const copying = computed(() => vs.plan?.copy ?? false)
const current = computed<Resolution>(() => (copying.value ? 'original' : vs.settings.resolution))
const index = computed(() => RESOLUTIONS.indexOf(current.value))

/** A resolution as big as the video or bigger would change nothing. */
function fits(r: Resolution): boolean {
  if (r === 'original' || !vs.info) return true
  return r < Math.min(vs.info.width, vs.info.height)
}

/** Whether this device's encoder takes the size; before a video is open, assume it does. */
function makes(r: Resolution): boolean {
  if (!vs.info || !vs.support) return true
  return vs.support.video[vs.settings.format].includes(r)
}

const resolutionNote = computed(() => {
  if (copying.value) return t('video.resolution.copyNote')
  if (vs.capped && vs.info) {
    const from = vs.capped.from === 'original' ? `${Math.min(vs.info.width, vs.info.height)}p` : label(vs.capped.from)
    return vs.capped.failed
      ? t('video.resolution.cappedFailed', { from })
      : t('video.resolution.capped', { format: formatLabel(vs.settings.format), from })
  }
  return t(`video.resolution.hint.${current.value}`)
})

function label(r: Resolution): string {
  return r === 'original' ? t('video.resolution.original') : `${r}p`
}

const dims = computed(() => {
  const plan = vs.plan
  if (!plan || !vs.info) return ''
  const fps = Math.round(vs.info.fps)
  return `${plan.width} × ${plan.height}${fps ? ` · ${fps} fps` : ''}`
})

/** Before a video is open the switch shows the setting; after, whether this video has sound at all. */
const hasSound = computed(() => !vs.info || !!vs.info.audio)
const on = computed(() => vs.settings.sound && hasSound.value)

const audioLabel = computed(() => {
  const a = vs.info?.audio
  if (!a) return ''
  const layout = a.channels === 1 ? t('video.sound.mono') : a.channels === 2 ? t('video.sound.stereo') : t('video.sound.channels', { n: a.channels })
  return `${codecLabel(a.codec)} · ${layout}`
})

const soundNote = computed(() => {
  const plan = vs.plan
  if (!vs.info) return ''
  if (!vs.info.audio) return t('video.sound.none')
  if (plan?.audioReason === 'cant-decode') return t('video.sound.cantRead', { codec: codecLabel(vs.info.audio.codec) })
  if (plan?.audioReason === 'cant-encode') return t('video.sound.cantMake', { format: formatLabel(vs.settings.format) })
  if (!plan || plan.audio === 'drop') return t('video.sound.muted')
  if (plan.audio === 'copy') return t('video.sound.copied')
  if (plan.audioReason === 'opus-in-mp4') return t('video.sound.opusInMp4')
  return t('video.sound.encoded', { codec: codecLabel(plan.audioCodec) })
})

/* The sound was asked for and will be left out. */
const soundWarn = computed(() => vs.plan?.audioReason === 'cant-encode' || vs.plan?.audioReason === 'cant-decode')
</script>

<style scoped>
.switch {
  position: relative;
  display: grid;
  grid-template-columns: repeat(var(--n), 1fr);
  height: 38px;
  padding: 3px;
  border-radius: 10px;
  background: var(--body-lo);
  box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.16);
}

.switch__thumb {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc((100% - 6px) / var(--n));
  border-radius: 7px;
  background: var(--body-hi);
  box-shadow: inset 0 1px 0 var(--hl), 0 1px 2px var(--shadow);
  transform: translateX(calc(var(--i) * 100%));
  transition: transform 320ms var(--spring);
}

.switch button {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border-radius: 7px;
  font-size: 13px;
  color: var(--ink-2);
  transition: color 200ms;
}

.switch button svg {
  width: 16px;
  height: 16px;
  flex: none;
}

.switch button[aria-checked='true'] {
  color: var(--ink);
  font-weight: 550;
}

.switch button[aria-checked='false']:hover:not(:disabled, [aria-disabled='true']) {
  color: var(--ink);
}

.switch button:disabled {
  opacity: 0.4;
  cursor: default;
}

.switch button[aria-disabled='true'] {
  opacity: 0.4;
  cursor: not-allowed;
}

/* Something changed from what was asked for: said in full ink, and in red when it costs the sound. */
.note.is-said {
  color: var(--ink);
}

.note.is-warn {
  color: var(--bad);
}

.switch.is-off .switch__thumb {
  opacity: 0.6;
}

.switch.is-off button[aria-checked='true']:disabled {
  opacity: 0.7;
}

.note {
  min-height: 18px;
  margin-top: 10px;
  overflow: hidden;
  font-size: 12.5px;
  color: var(--ink-2);
  white-space: nowrap;
  text-overflow: ellipsis;
}

@media (min-width: 901px) and (max-height: 760px) {
  .switch {
    height: 34px;
  }

  .note {
    margin-top: 8px;
  }
}
</style>
