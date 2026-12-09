<template>
  <DocPage title="Página não encontrada" lede="Não há nada neste endereço." :sections="[]">
    <p class="statement">Esta página não existe.</p>
    <p>
      O link pode ser antigo ou estar digitado errado. O conversor está na <RouterLink :to="href('/')">página inicial</RouterLink>, e
      você pode ver como o Shifteo trata suas imagens na <RouterLink :to="href('/privacy')">página de privacidade</RouterLink>.
    </p>
  </DocPage>
</template>

<script setup lang="ts">
import { href } from '@/i18n'
import { RouterLink } from 'vue-router'
import DocPage from '@/components/DocPage.vue'
</script>
