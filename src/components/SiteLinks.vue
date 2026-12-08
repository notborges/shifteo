<template>
  <nav class="site-links" aria-label="About Shifteo">
    <RouterLink to="/guides" class="link">Guides</RouterLink>
    <RouterLink to="/privacy" class="link">Privacy</RouterLink>
    <RouterLink to="/licenses" class="link">Licenses</RouterLink>
    <a :href="SOURCE_REPOSITORY_URL" class="link" target="_blank" rel="noopener">Source</a>
  </nav>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { SOURCE_REPOSITORY_URL } from '@/constants/site'
</script>
