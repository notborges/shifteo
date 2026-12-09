<template>
  <!-- A native menu, so phones get their own picker. The visible part is just the language's code. -->
  <label v-tip="t('nav.language')" class="tool lang">
    <span class="lang__code" aria-hidden="true">{{ locale.toUpperCase() }}</span>
    <select :value="locale" :aria-label="t('nav.language')" @change="choose(($event.target as HTMLSelectElement).value)">
      <option v-for="code in LOCALES" :key="code" :value="code" :lang="LOCALE_TAGS[code]">{{ LOCALE_NAMES[code] }}</option>
    </select>
  </label>
</template>

<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { LOCALES, LOCALE_NAMES, LOCALE_TAGS, isLocale, locale, localizePath, rememberLocale, t } from '@/i18n'

const route = useRoute()
const router = useRouter()

function choose(code: string) {
  if (!isLocale(code) || code === locale.value) return
  rememberLocale(code)
  void router.push({ path: localizePath(route.path, code), query: route.query, hash: route.hash })
}
</script>

<style scoped>
.lang {
  position: relative;
  width: auto;
  padding: 0 8px;
  font-size: 12px;
  font-weight: 550;
  letter-spacing: 0.04em;
  cursor: pointer;
}

.lang select {
  position: absolute;
  inset: 0;
  width: 100%;
  opacity: 0;
  cursor: pointer;
}

.lang select:focus-visible {
  outline: none;
}

.lang:has(select:focus-visible) {
  outline: 2px solid var(--ink);
  outline-offset: 3px;
}
</style>
