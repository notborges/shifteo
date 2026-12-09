<template>
  <DocPage title="Page not found" lede="There’s nothing at this address." :sections="[]">
    <p class="statement">This page doesn’t exist.</p>
    <p>
      The link may be old or mistyped. Images are on the <RouterLink :to="href('/')">home page</RouterLink>, videos on the
      <RouterLink :to="href('/video')">video page</RouterLink>, and how Shifteo handles your files is on the <RouterLink :to="href('/privacy')">privacy page</RouterLink>.
    </p>
  </DocPage>
</template>

<script setup lang="ts">
import { href } from '@/i18n'
import { RouterLink } from 'vue-router'
import DocPage from '@/components/DocPage.vue'
</script>
