<template>
  <section class="intro" aria-labelledby="intro-title">
    <div class="intro__copy">
      <h1 id="intro-title" class="intro__title">{{ copy.title }}</h1>
      <p class="intro__lede">{{ copy.lede }}</p>

      <div class="intro__actions">
        <button class="primary" type="button" :disabled="video && !videoSupported" @click="emit('choose')">
          <Icon name="plus" />
          {{ copy.choose }}
        </button>
        <span v-if="video" class="intro__or">{{ t('video.intro.or') }}</span>
        <span v-else class="intro__or">{{ t('intro.or') }} <kbd>{{ pasteKey }}</kbd></span>
      </div>
      <p v-if="video && !videoSupported" class="intro__warn" role="note">{{ t('video.intro.unsupported') }}</p>

      <dl class="facts">
        <div v-for="f in copy.facts" :key="f.term" class="facts__row">
          <dt>{{ f.term }}</dt>
          <dd>{{ f.text }}</dd>
        </div>
        <div class="facts__row">
          <dt>{{ t('intro.price') }}</dt>
          <dd>{{ t('intro.free') }} <a :href="SOURCE_REPOSITORY_URL" target="_blank" rel="noopener">{{ t('intro.openSource') }}</a></dd>
        </div>
      </dl>
    </div>

    <!-- The sample, shown the way the workspace will show it: original on the left, the result on the right. -->
    <figure class="sample">
      <button class="sample__open" type="button" :disabled="loading || (video && !videoSupported)" @click="trySample">
        <img
          :key="sample.poster"
          class="sample__img"
          :src="sample.poster"
          :alt="sample.alt"
          width="1227"
          height="1534"
          decoding="async"
        />
        <span class="sample__line" aria-hidden="true" />
        <span class="glass tag tag--left">
          <span class="tag__title">{{ t('compare.original') }}</span>
          <span class="tag__meta num">{{ sample.before }}</span>
        </span>
        <span class="glass tag tag--right">
          <span class="tag__title">{{ sample.format }}</span>
          <span class="tag__meta num">{{ sample.after }}</span>
        </span>
        <span class="sample__call">{{ loading ? t('intro.opening') : sample.call }}</span>
      </button>
      <figcaption class="sample__credit">{{ sample.credit }}</figcaption>
    </figure>
  </section>
</template>

<script setup lang="ts">
import { t } from '@/i18n'
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import { chord } from '@/app/commands'
import { formatBytes } from '@/app/output'
import { SOURCE_REPOSITORY_URL } from '@/constants/site'
import { useWorkspace } from '@/app/stores/workspace'
import { useVideo } from '@/app/stores/video'
import { hasWebCodecs } from '@/app/video/plan'
import { useToastStore } from '@/app/stores/toast'

/* The empty screen: what Shifteo does, and a sample to try it on. Images and video each have their own. */

const props = withDefaults(defineProps<{ kind?: 'images' | 'video' }>(), { kind: 'images' })
const emit = defineEmits<{ (e: 'choose'): void }>()
const ws = useWorkspace()
const vs = useVideo()
const loading = ref(false)
const pasteKey = chord('V')
const video = computed(() => props.kind === 'video')

const videoSupported = hasWebCodecs

const copy = computed(() => video.value
  ? {
      title: t('video.intro.title'),
      lede: t('video.intro.lede'),
      choose: t('video.intro.choose'),
      facts: [
        { term: t('video.intro.opens'), text: t('video.intro.opensList') },
        { term: t('video.intro.saves'), text: t('video.intro.savesList') },
        { term: t('video.intro.uploads'), text: t('video.intro.uploadsText') }
      ]
    }
  : {
      title: t('intro.title'),
      lede: t('intro.lede'),
      choose: t('intro.choose'),
      facts: [
        { term: t('intro.opens'), text: t('intro.opensList') },
        { term: t('intro.limits'), text: t('intro.limitsText') },
        { term: t('intro.uploads'), text: t('intro.uploadsText') }
      ]
    })

/* Each sample's numbers are what Shifteo makes of it with the settings it starts with. */
const VIDEO_SAMPLE = { before: 9_224_366, after: 3_790_000 }

const sample = computed(() => video.value
  ? {
      poster: '/samples/kuehlungsborn-beach-intro.webp',
      alt: t('video.intro.sampleAlt'),
      before: `MOV · ${formatBytes(VIDEO_SAMPLE.before)}`,
      format: 'MP4',
      after: `${formatBytes(VIDEO_SAMPLE.after)} · ${t('change.smaller', { n: Math.round((1 - VIDEO_SAMPLE.after / VIDEO_SAMPLE.before) * 100) })}`,
      call: t('video.intro.try'),
      credit: t('video.intro.credit')
    }
  : {
      poster: '/samples/symi-houses-intro.webp',
      alt: t('intro.sampleAlt'),
      before: `JPEG · ${formatBytes(3_130_000)}`,
      format: 'WebP',
      after: `${formatBytes(657_000)} · ${t('change.smaller', { n: 79 })}`,
      call: t('intro.try'),
      credit: t('intro.credit')
    })


async function trySample() {
  loading.value = true
  try {
    const name = video.value ? 'kuehlungsborn-beach.mov' : 'symi-houses.jpg'
    const res = await fetch(`/samples/${name}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const blob = await res.blob()
    if (video.value) await vs.open(new File([blob], name, { type: 'video/quicktime' }))
    else await ws.addFiles([new File([blob], name, { type: 'image/jpeg' })])
  } catch {
    useToastStore().error(video.value ? t('video.intro.sampleFailed') : t('intro.sampleFailed'), t('intro.sampleFailedHint'))
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.intro {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 0.92fr);
  color: var(--screen-ink);
}

.intro__copy {
  display: flex;
  flex-direction: column;
  justify-content: safe center;
  min-height: 0;
  padding: 48px clamp(28px, 3.4vw, 64px);
  overflow-y: auto;
  container-type: inline-size;
}

/* Each sentence on one line: the size follows the column, so longer languages still fit two lines. */
.intro__title {
  max-width: 9em;
  font-size: min(clamp(36px, 3.9vw, 58px), 12.2cqi);
  font-weight: 600;
  font-stretch: 90%;
  letter-spacing: -0.03em;
  line-height: 1;
  text-wrap: balance;
}

.intro__lede {
  max-width: 27em;
  margin-top: 20px;
  font-size: 16px;
  line-height: 1.5;
  color: var(--screen-ink-2);
}

.intro__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 16px;
  margin-top: 32px;
}

.intro__or {
  font-size: 13px;
  color: var(--screen-ink-2);
}

.intro__warn {
  max-width: 27em;
  margin-top: 14px;
  font-size: 13.5px;
  color: #ffc46b;
}

.primary:disabled {
  opacity: 0.5;
  cursor: default;
}

/* Dropping and pasting are for computers. */
@media (hover: none) and (pointer: coarse) {
  .intro__or {
    display: none;
  }
}

kbd {
  padding: 1px 6px;
  border-radius: 4px;
  font: inherit;
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.22);
}

/* A spec plate: what goes in, how much, and where it goes. */
.facts {
  display: grid;
  max-width: 30em;
  margin-top: 44px;
  font-size: 13px;
  line-height: 1.45;
}

.facts__row {
  display: grid;
  grid-template-columns: 72px 1fr;
  gap: 12px;
  padding: 9px 0;
  border-top: 1px solid rgb(255 255 255 / 0.08);
}

.facts dt {
  color: var(--screen-ink-2);
}

.facts dd {
  color: var(--screen-ink);
}

/* The sample bleeds to the edges of the screen. */
.sample {
  position: relative;
  min-height: 0;
}

.sample__open {
  position: absolute;
  inset: 0;
  display: block;
  overflow: hidden;
  background: #1d1e1d;
  cursor: pointer;
}

.sample__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 700ms var(--ease), filter 300ms;
}

.sample__open:hover .sample__img {
  transform: scale(1.02);
}

.sample__open:disabled .sample__img {
  filter: brightness(0.7);
}

.sample__line {
  position: absolute;
  inset: 0 auto 0 50%;
  width: 1px;
  margin-left: -0.5px;
  background: rgb(255 255 255 / 0.9);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.25);
}

/* The way in sits where the comparison's handle would be. */
.sample__call {
  position: absolute;
  top: 50%;
  left: 50%;
  padding: 11px 16px;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  border-radius: 9px;
  color: #161716;
  background: #e9e9e3;
  box-shadow: inset 0 1px 0 #fff, 0 6px 20px -4px rgb(0 0 0 / 0.55);
  transform: translate(-50%, -50%);
  transition: transform 220ms var(--spring);
}

.sample__open:hover .sample__call {
  transform: translate(-50%, -50%) scale(1.04);
}

.sample__open:focus-visible {
  outline: none;
}

.sample__open:focus-visible .sample__call {
  outline: 2px solid #e9e9e3;
  outline-offset: 3px;
}

.sample__credit {
  position: absolute;
  right: 12px;
  bottom: 10px;
  max-width: calc(50% - 24px);
  font-size: 11.5px;
  text-align: right;
  color: rgb(255 255 255 / 0.82);
  text-shadow: 0 1px 3px rgb(0 0 0 / 0.7);
  pointer-events: none;
}

/* Laptop screens with the browser's toolbars: tighten the spacing so the plate still fits. */
@media (min-width: 1101px) and (max-height: 760px) {
  .intro__copy {
    padding-block: 28px;
  }

  .intro__actions {
    margin-top: 24px;
  }

  .facts {
    margin-top: 28px;
  }
}

@media (min-width: 1101px) and (max-height: 680px) {
  .intro__copy {
    padding-block: 20px;
  }

  .intro__title {
    font-size: min(clamp(34px, 3.4vw, 48px), 12.2cqi);
  }

  .intro__lede {
    margin-top: 14px;
  }

  .intro__actions {
    margin-top: 18px;
  }

  .facts {
    margin-top: 20px;
  }

  .facts__row {
    padding-block: 6px;
  }
}

@media (max-width: 1100px) {
  /* Stacked: when the copy and photo don't both fit, the whole panel scrolls rather than cutting the copy off. */
  .intro {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(240px, 1fr);
    overflow-y: auto;
  }

  .intro__copy {
    justify-content: flex-start;
    min-height: auto;
    padding: 36px 32px 28px;
    overflow-y: visible;
  }

  .facts {
    margin-top: 28px;
  }
}

@media (max-width: 900px) {
  .intro {
    position: static;
    grid-template-rows: auto;
  }

  .intro__copy {
    padding: 28px 20px 24px;
  }

  .sample {
    aspect-ratio: 4 / 3;
  }
}
</style>
