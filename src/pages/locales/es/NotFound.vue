<template>
  <DocPage title="Página no encontrada" lede="No hay nada en esta dirección." :sections="[]">
    <p class="statement">Esta página no existe.</p>
    <p>
      El enlace puede ser antiguo o estar mal escrito. El conversor está en la <RouterLink :to="href('/')">página de inicio</RouterLink>, y
      puedes ver cómo Shifteo trata tus imágenes en la <RouterLink :to="href('/privacy')">página de privacidad</RouterLink>.
    </p>
  </DocPage>
</template>

<script setup lang="ts">
import { href } from '@/i18n'
import { RouterLink } from 'vue-router'
import DocPage from '@/components/DocPage.vue'
</script>
