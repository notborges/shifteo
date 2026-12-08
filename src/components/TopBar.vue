<template>
  <header class="topbar">
    <div class="lockup">
      <RouterLink to="/" class="brand" aria-label="Shifteo home">
        <BrandMark />
        <span class="wordmark">Shifteo</span>
      </RouterLink>
      <a
        v-tip="{ text: 'mosi', hint: 'Ordinary software, made interesting, by Pedro Borges' }"
        :href="MOSI_URL"
        class="maker"
        target="_blank"
        rel="noopener"
        aria-label="by mosi"
      >by <MosiMark class="maker__mark" /></a>
    </div>

    <nav class="topbar__links" aria-label="About Shifteo">
      <RouterLink to="/guides" class="link">Guides</RouterLink>
      <RouterLink to="/privacy" class="link">Privacy</RouterLink>
      <RouterLink to="/licenses" class="link">Licenses</RouterLink>
      <a :href="SOURCE_REPOSITORY_URL" class="link" target="_blank" rel="noopener">Source</a>
    </nav>

    <div class="topbar__tools">
      <button
        v-if="shortcuts"
        v-tip="{ text: 'Keyboard shortcuts', keys: ['?'] }"
        class="tool"
        type="button"
        aria-label="Keyboard shortcuts"
        @click="emit('shortcuts')"
      ><Icon name="keyboard" /></button>
      <button
        v-tip="theme === 'dark' ? 'Light mode' : 'Dark mode'"
        class="tool theme"
        type="button"
        :aria-label="theme === 'dark' ? 'Switch to light' : 'Switch to dark'"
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
import { RouterLink } from 'vue-router'
import BrandMark from './BrandMark.vue'
import Icon from './Icon.vue'
import MosiMark from './MosiMark.vue'
import { theme, toggleTheme } from '@/app/theme'
import { MOSI_URL, SOURCE_REPOSITORY_URL } from '@/constants/site'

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
.topbar__links .router-link-exact-active {
  position: relative;
  color: var(--ink);
}

.topbar__links .router-link-exact-active::before {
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

@media (max-width: 900px) {
  .topbar__links {
    display: none;
  }

  .topbar__tools {
    margin-left: auto;
  }
}
</style>
