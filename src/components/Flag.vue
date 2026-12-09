<template>
  <!-- Drawn simply, to read at 18 px: the Union Jack for English, Brazil and Spain without their emblems' detail. -->
  <svg class="flag" viewBox="0 0 30 20" aria-hidden="true">
    <defs>
      <clipPath :id="`${id}-box`"><rect width="30" height="20" rx="3" /></clipPath>
    </defs>
    <g :clip-path="`url(#${id}-box)`">
      <template v-if="code === 'en'">
        <svg width="30" height="20" viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice">
          <clipPath :id="`${id}-x`"><path d="M30 15h30v15zv15H0zH0V0zV0h30z" /></clipPath>
          <rect width="60" height="30" fill="#012169" />
          <path d="M0 0l60 30m0-30L0 30" stroke="#fff" stroke-width="6" />
          <path d="M0 0l60 30m0-30L0 30" :clip-path="`url(#${id}-x)`" stroke="#c8102e" stroke-width="4" />
          <path d="M30 0v30M0 15h60" stroke="#fff" stroke-width="10" />
          <path d="M30 0v30M0 15h60" stroke="#c8102e" stroke-width="6" />
        </svg>
      </template>
      <template v-else-if="code === 'pt'">
        <rect width="30" height="20" fill="#009c3b" />
        <path d="M15 2.6L27.4 10 15 17.4 2.6 10z" fill="#ffdf00" />
        <circle cx="15" cy="10" r="4.3" fill="#002776" />
        <path d="M10.9 9.1c2.7-.6 5.6-.2 8.1 1.3" stroke="#fff" stroke-width=".9" fill="none" />
      </template>
      <template v-else>
        <rect width="30" height="20" fill="#aa151b" />
        <rect y="5" width="30" height="10" fill="#f1bf00" />
      </template>
    </g>
    <!-- A hairline edge, so white and yellow parts don't melt into a light panel. -->
    <rect x=".25" y=".25" width="29.5" height="19.5" rx="2.85" fill="none" stroke="rgb(0 0 0 / 0.18)" stroke-width=".5" />
  </svg>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import type { Locale } from '@/i18n'

defineProps<{ code: Locale }>()
const id = `flag-${useId()}`
</script>

<style scoped>
.flag {
  display: block;
  width: 18px;
  height: 12px;
  flex: none;
}
</style>
