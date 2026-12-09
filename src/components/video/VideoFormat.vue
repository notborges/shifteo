<template>
  <section aria-labelledby="vformat-title">
    <header class="group__head">
      <h2 id="vformat-title" class="group__title">{{ t('format.title') }}</h2>
      <span class="group__aside">{{ from }}</span>
    </header>

    <!--
      Video formats on the first row; moving pictures and sound alone on the second, as the image
      page sets its formats out in rows of three.
    -->
    <div class="keys" :class="{ 'is-two-rows': extras.length > 0 }" role="radiogroup" aria-labelledby="vformat-title">
      <!-- A format this device can't make stays visible, marked, with the reason in its tip. -->
      <button
        v-for="(f, i) in shown"
        :key="f.id"
        v-tip="{ text: f.label, keys: [String(i + 1)], hint: makes(f.id) ? tipOf(f) : t('video.format.cant', { format: f.label }) }"
        type="button"
        role="radio"
        class="key fkey"
        :style="{ gridColumn: `span ${isExtra(f.id) ? 2 : 6 / videos.length}` }"
        :aria-checked="vs.settings.format === f.id"
        :aria-disabled="!makes(f.id) || undefined"
        :aria-label="f.label"
        @click="pick(f.id)"
      >
        <span class="fkey__name">{{ f.label }}<small>{{ f.codecs }}</small></span>
        <span class="led" />
      </button>
    </div>

    <p class="note">
      <Transition name="note" mode="out-in">
        <span :key="vs.settings.format">{{ note }}</span>
      </Transition>
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { t } from '@/i18n'
import { useVideo } from '@/app/stores/video'
import { containerLabel } from '@/app/video/labels'
import { isExtra, type VideoFormat } from '@/app/video/plan'

const vs = useVideo()

interface VideoFormatInfo {
  id: VideoFormat
  label: string
  codecs: string
}

const FORMATS: VideoFormatInfo[] = [
  { id: 'mp4', label: 'MP4', codecs: 'H.264' },
  { id: 'hevc', label: 'HEVC', codecs: 'H.265' },
  { id: 'webm', label: 'WebM', codecs: 'VP9' },
  { id: 'gif', label: 'GIF', codecs: 'Loop' },
  { id: 'webp', label: 'WebP', codecs: 'Loop' },
  { id: 'm4a', label: 'M4A', codecs: 'Sound' }
]

const shown = computed(() => FORMATS.filter(f => vs.formats.includes(f.id)))
const videos = computed(() => shown.value.filter(f => !isExtra(f.id)))
const extras = computed(() => shown.value.filter(f => isExtra(f.id)))
/* A video format's tip names its codec; the others say what they are. */
const tipOf = (f: VideoFormatInfo) => (isExtra(f.id) ? t(`video.format.${f.id}`) : f.codecs)
const makes = (id: VideoFormat) => vs.canMake(id)
const pick = (id: VideoFormat) => vs.pickFormat(id)

const note = computed(() => {
  const f = vs.settings.format
  const label = FORMATS.find(x => x.id === f)!.label
  return makes(f) ? t(`video.format.${f}`) : t('video.format.cant', { format: label })
})

const from = computed(() => (vs.info ? t('video.from', { format: containerLabel(vs.info) }) : ''))
</script>

<style scoped>
.keys {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
}

.fkey {
  justify-content: space-between;
  gap: 4px;
  height: 46px;
  padding: 0 9px 0 12px;
  font-size: 14px;
}

.fkey__name {
  white-space: nowrap;
}

.fkey__name small {
  margin-left: 5px;
  font-size: 11.5px;
  font-weight: 450;
  color: var(--ink-3);
}

/* Three keys a row on the narrowest phones: what each is goes in its tip. */
@media (max-width: 370px) {
  .fkey__name small {
    display: none;
  }
}

.fkey[aria-disabled='true'] {
  opacity: 0.5;
  cursor: not-allowed;
}

.fkey[aria-disabled='true']:hover {
  background: var(--cap);
}

.fkey[aria-disabled='true']:active {
  transform: none;
}

.fkey .led {
  align-self: flex-start;
  margin-top: 9px;
}

.note {
  min-height: 18px;
  margin-top: 12px;
  font-size: 12.5px;
  color: var(--ink-2);
}

@media (min-width: 901px) and (max-height: 940px) {
  .fkey {
    height: 42px;
  }

  .note {
    margin-top: 10px;
  }
}

/* Two rows of keys on a laptop's screen: a little lower, so every setting and the button fit. */
@media (min-width: 901px) and (max-height: 820px) {
  .keys {
    gap: 6px;
  }

  .fkey {
    height: 36px;
  }

  .note {
    margin-top: 8px;
  }
}

@media (min-width: 901px) and (max-height: 760px) {
  .fkey {
    height: 34px;
  }
}

.note-enter-active,
.note-leave-active {
  transition: opacity 120ms, transform 160ms var(--ease);
}

.note-enter-from {
  opacity: 0;
  transform: translateY(3px);
}

.note-leave-to {
  opacity: 0;
  transform: translateY(-3px);
}
</style>
