<template>
  <!-- A guide's next step, inside the reading: the converter, set up for the job. -->
  <RouterLink class="open" :to="href(to)"><slot /><Icon name="arrow-right" /></RouterLink>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import Icon from './Icon.vue'
import { href } from '@/i18n'

defineProps<{ to: string }>()
</script>

<style scoped>
.open {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 46px;
  margin-bottom: 52px;
  padding: 0 16px 0 20px;
  border-radius: 10px;
  font-size: 15px;
  font-weight: 600;
  white-space: nowrap;
  color: #161716;
  text-decoration: none;
  background: #e9e9e3;
  box-shadow: inset 0 1px 0 #fff, 0 2px 0 #9d9e97;
  transition: transform 80ms var(--ease), box-shadow 80ms var(--ease);
}

.open svg {
  width: 18px;
  height: 18px;
}

.open:active {
  transform: translateY(2px);
  box-shadow: inset 0 1px 0 #fff, 0 0 0 #9d9e97;
}

@media (max-width: 900px) {
  .open {
    margin-bottom: 32px;
  }
}
</style>
