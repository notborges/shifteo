<template>
  <section aria-labelledby="vformat-title">
    <header class="group__head">
      <h2 id="vformat-title" class="group__title">{{ t('format.title') }}</h2>
      <span class="group__aside">{{ from }}</span>
    </header>

    <div class="keys" role="radiogroup" aria-labelledby="vformat-title">
      <button
        v-for="(f, i) in FORMATS"
        :key="f.id"
        v-tip="{ text: f.label, keys: [String(i + 1)], hint: f.codecs }"
        type="button"
        role="radio"
        class="key fkey"
        :aria-checked="vs.settings.format === f.id"
        :aria-label="f.label"
        @click="vs.updateSettings({ format: f.id })"
      >
        <span class="fkey__name">{{ f.label }}<small>{{ f.codecs }}</small></span>
        <span class="led" />
      </button>
    </div>

    <p class="note">
      <Transition name="note" mode="out-in">
        <span :key="vs.settings.format">{{ t(`video.format.${vs.settings.format}`) }}</span>
      </Transition>
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { t } from '@/i18n'
import { useVideo } from '@/app/stores/video'
import { containerLabel } from '@/app/video/labels'
import type { VideoContainer } from '@/app/video/plan'

const vs = useVideo()

interface VideoFormatInfo {
  id: VideoContainer
  label: string
  codecs: string
}

const FORMATS: VideoFormatInfo[] = [
  { id: 'mp4', label: 'MP4', codecs: 'H.264' },
  { id: 'webm', label: 'WebM', codecs: 'VP9' }
]

const from = computed(() => (vs.info ? t('video.from', { format: containerLabel(vs.info) }) : ''))
</script>

<style scoped>
.keys {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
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
