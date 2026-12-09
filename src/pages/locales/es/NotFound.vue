<template>
  <DocPage title="Página no encontrada" lede="No hay nada en esta dirección." :sections="[]">
    <p class="statement">Esta página no existe.</p>
    <p>
      El enlace puede ser antiguo o estar mal escrito. Las imágenes están en la <RouterLink :to="href('/')">página de inicio</RouterLink>, los vídeos en la
      <RouterLink :to="href('/video')">página de vídeo</RouterLink>, y puedes ver cómo Shifteo trata tus archivos en la <RouterLink :to="href('/privacy')">página de privacidad</RouterLink>.
    </p>
  </DocPage>
</template>

<script setup lang="ts">
import { href } from '@/i18n'
import { RouterLink } from 'vue-router'
import DocPage from '@/components/DocPage.vue'
</script>
