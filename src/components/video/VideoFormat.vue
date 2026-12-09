<template>
  <section aria-labelledby="vformat-title">
    <header class="group__head">
      <h2 id="vformat-title" class="group__title">{{ t('format.title') }}</h2>
      <span class="group__aside">{{ from }}</span>
    </header>

    <div class="keys" :class="{ 'is-three': keys.length > 2 }" role="radiogroup" aria-labelledby="vformat-title" :style="{ '--n': keys.length }">
      <!-- A format this device can't make stays visible, marked, with the reason in its tip. -->
      <button
        v-for="(f, i) in keys"
        :key="f.id"
        v-tip="{ text: f.label, keys: [String(i + 1)], hint: makes(f.id) ? f.codecs : t('video.format.cant', { format: f.label }) }"
        type="button"
        role="radio"
        class="key fkey"
        :aria-checked="vs.settings.format === f.id"
        :aria-disabled="!makes(f.id) || undefined"
        :aria-label="f.label"
        @click="pick(f.id)"
      >
        <span class="fkey__name">{{ f.label }}<small>{{ f.codecs }}</small></span>
        <span class="led" />
      </button>
    </div>

    <!-- Moving pictures with no sound, and sound with no picture, as the image page offers its less common formats. -->
    <p v-if="others.length" class="others">
      {{ t('format.also') }}
      <button
        v-for="(f, i) in others"
        :key="f.id"
        v-tip="{ text: f.label, keys: [String(keys.length + i + 1)], hint: t(`video.format.${f.id}`) }"
        type="button"
        class="other"
        :aria-pressed="vs.settings.format === f.id"
        @click="pick(f.id)"
      >{{ f.label }}</button>
    </p>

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
  { id: 'gif', label: 'GIF', codecs: '' },
  { id: 'webp', label: 'WebP', codecs: '' },
  { id: 'm4a', label: 'M4A', codecs: '' }
]

const shown = computed(() => FORMATS.filter(f => vs.formats.includes(f.id)))
const keys = computed(() => shown.value.filter(f => !isExtra(f.id)))
const others = computed(() => shown.value.filter(f => isExtra(f.id)))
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
  grid-template-columns: repeat(var(--n, 2), minmax(0, 1fr));
  gap: 8px;
}

.fkey {
  justify-content: space-between;
  height: 46px;
  padding: 0 11px 0 12px;
  font-size: 14px;
}

.fkey__name small {
  margin-left: 7px;
  font-size: 11.5px;
  font-weight: 450;
  color: var(--ink-3);
}

/* Three keys on the narrowest phones: the codec is in each key's tip. */
@media (max-width: 370px) {
  .keys.is-three .fkey__name small {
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

.others {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-top: 6px;
  font-size: 12.5px;
  color: var(--ink-3);
}

.other {
  padding: 2px 6px;
  border-radius: 5px;
  color: var(--ink-2);
  transition: background-color 150ms, color 150ms;
}

.other:hover {
  color: var(--ink);
}

.other[aria-pressed='true'] {
  color: var(--ink);
  background: var(--body-lo);
  box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.12);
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
