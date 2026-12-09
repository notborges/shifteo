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

    <SiteLinks class="topbar__links" />

    <div class="topbar__tools">
      <LanguagePicker class="topbar__lang" />
      <button
        v-if="shortcuts"
        v-tip="{ text: t('shortcuts.title'), keys: ['?'] }"
        class="tool"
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
import { RouterLink } from 'vue-router'
import BrandMark from './BrandMark.vue'
import Icon from './Icon.vue'
import MosiMark from './MosiMark.vue'
import SiteLinks from './SiteLinks.vue'
import LanguagePicker from './LanguagePicker.vue'
import { theme, toggleTheme } from '@/app/theme'
import { MOSI_URL } from '@/constants/site'

withDefaults(defineProps<{ shortcuts?: boolean }>(), { shortcuts: true })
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
  gap: 2px;
  margin-right: -6px;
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
  .topbar__tools .tool:not(.theme) {
    display: none;
  }
}

@media (max-width: 900px) {
  .topbar__links {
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
