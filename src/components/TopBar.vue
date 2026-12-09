<template>
  <header class="topbar">
    <div class="lockup">
      <RouterLink :to="href('/')" class="brand" :aria-label="t('nav.home')">
        <BrandMark />
        <span class="wordmark">Shifteo</span>
      </RouterLink>
      <a
        v-tip="{ text: 'mosi', hint: t('nav.mosi') }"
        :href="MOSI_URL"
        class="maker"
        target="_blank"
        rel="noopener"
        :aria-label="t('nav.byMosi')"
      >{{ t('nav.by') }} <MosiMark class="maker__mark" /></a>
    </div>

    <ModeSwitch v-if="modes" class="topbar__mode" />

    <SiteLinks class="topbar__links" />

    <div class="topbar__tools">
      <template v-if="history">
        <button
          v-tip="{ text: t('history.undo'), keys: [MOD, 'Z'] }"
          class="tool"
          type="button"
          :aria-label="t('history.undo')"
          :disabled="!history_.canUndo"
          @click="onVideo ? vs.undo() : ws.undo()"
        ><Icon name="undo" /></button>
        <button
          v-tip="{ text: t('history.redo'), keys: [MOD, '⇧', 'Z'] }"
          class="tool"
          type="button"
          :aria-label="t('history.redo')"
          :disabled="!history_.canRedo"
          @click="onVideo ? vs.redo() : ws.redo()"
        ><Icon name="redo" /></button>
        <span class="topbar__sep" aria-hidden="true" />
      </template>
      <LanguagePicker class="topbar__lang" />
      <button
        v-if="shortcuts"
        v-tip="{ text: t('shortcuts.title'), keys: ['?'] }"
        class="tool shortcuts"
        type="button"
        :aria-label="t('shortcuts.title')"
        @click="emit('shortcuts')"
      ><Icon name="keyboard" /></button>
      <button
        v-tip="theme === 'dark' ? t('nav.light') : t('nav.dark')"
        class="tool theme"
        type="button"
        :aria-label="theme === 'dark' ? t('nav.toLight') : t('nav.toDark')"
        @click="toggleTheme"
      >
        <Transition name="swap" mode="out-in">
          <Icon :key="theme" :name="theme === 'dark' ? 'sun' : 'moon'" />
        </Transition>
      </button>
    </div>
  </header>
</template>

<script setup lang="ts">
import { t, href } from '@/i18n'
import { MOD } from '@/app/commands'
import { useWorkspace } from '@/app/stores/workspace'
import { historyState } from '@/app/stores/history'
import { useVideo, videoHistory } from '@/app/stores/video'
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import BrandMark from './BrandMark.vue'
import Icon from './Icon.vue'
import MosiMark from './MosiMark.vue'
import SiteLinks from './SiteLinks.vue'
import LanguagePicker from './LanguagePicker.vue'
import ModeSwitch from './ModeSwitch.vue'
import { theme, toggleTheme } from '@/app/theme'
import { MOSI_URL } from '@/constants/site'

withDefaults(defineProps<{ shortcuts?: boolean; history?: boolean; modes?: boolean }>(), { shortcuts: true, history: false, modes: false })
const ws = useWorkspace()
const vs = useVideo()
const route = useRoute()
/* Each page undoes its own changes. */
const onVideo = computed(() => route.meta.mode === 'video')
const history_ = computed(() => (onVideo.value ? videoHistory : historyState))
const emit = defineEmits<{ (e: 'shortcuts'): void }>()
</script>

<style scoped>
.topbar {
  display: flex;
  align-items: center;
  gap: 20px;
  min-width: 0;
}

.lockup {
  display: flex;
  align-items: center;
  gap: 10px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 9px;
  text-decoration: none;
  color: var(--ink);
}

/* Sits on the wordmark's baseline. */
.maker {
  white-space: nowrap;
  margin-top: 3px;
  font-size: 12.5px;
  color: var(--ink-3);
  text-decoration: none;
  transition: color 150ms;
}

.maker__mark {
  /* The letters stand 10px tall, a touch over the wordmark's lowercase. */
  font-size: 14px;
  margin-left: 1px;
}

.maker:hover {
  color: var(--ink);
}

.topbar__mode {
  flex: none;
  margin-left: 12px;
}

/* Narrower windows: the switch drops its icons so the links keep their room. */
@media (max-width: 1100px) {
  .topbar__mode :deep(.mode__opt) {
    padding: 0 12px;
  }

  .topbar__mode :deep(.mode__opt svg) {
    display: none;
  }
}

.topbar__links {
  display: flex;
  gap: 20px;
  margin-left: auto;
  font-size: 13px;
}

/* The current page gets a lit dot. */
.topbar__links :deep(.router-link-exact-active) {
  position: relative;
  color: var(--ink);
}

.topbar__links :deep(.router-link-exact-active)::before {
  content: '';
  position: absolute;
  top: 50%;
  left: -10px;
  width: 5px;
  height: 5px;
  margin-top: -2.5px;
  border-radius: 50%;
  background: var(--led);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--led) 22%, transparent), 0 0 6px color-mix(in srgb, var(--led) 70%, transparent);
}

.topbar__tools {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-right: -6px;
}

.topbar__sep {
  width: 1px;
  height: 18px;
  margin: 0 6px;
  background: var(--line-strong);
}

/* The theme icon turns as it changes, rather than the usual swap. */
.swap-enter-active,
.swap-leave-active {
  transition: opacity 150ms, transform 250ms var(--spring);
}

.swap-enter-from {
  opacity: 0;
  transform: rotate(-60deg) scale(0.7);
}

.swap-leave-to {
  opacity: 0;
  transform: rotate(60deg) scale(0.7);
}

/* No keyboard, no shortcuts to list. */
@media (hover: none) and (pointer: coarse) {
  .topbar__tools .shortcuts {
    display: none;
  }
}

/* A narrow phone has room for the name and the tools only. */
@media (max-width: 480px) {
  .maker {
    display: none;
  }

  .topbar__lang :deep(.lang__code) {
    display: none;
  }
}

@media (max-width: 900px) {
  .topbar__links,
  .topbar__mode {
    display: none;
  }

  .topbar__tools .tool {
    width: 44px;
    height: 44px;
  }

  .topbar__tools {
    margin-left: auto;
  }
}
</style>
