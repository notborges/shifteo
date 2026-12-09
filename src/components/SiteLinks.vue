<template>
  <nav class="site-links" :aria-label="t('nav.about')">
    <RouterLink :to="href('/guides')" class="link">{{ t('nav.guides') }}</RouterLink>
    <RouterLink :to="href('/privacy')" class="link">{{ t('nav.privacy') }}</RouterLink>
    <RouterLink :to="href('/licenses')" class="link">{{ t('nav.licenses') }}</RouterLink>
    <a :href="SOURCE_REPOSITORY_URL" class="link" target="_blank" rel="noopener">{{ t('nav.source') }}</a>
  </nav>
</template>

<script setup lang="ts">
import { t, href } from '@/i18n'
import { RouterLink } from 'vue-router'
import { SOURCE_REPOSITORY_URL } from '@/constants/site'
</script>
