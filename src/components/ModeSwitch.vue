<template>
  <!-- Two pages of the same device: images, or one video. Each keeps its own work while the other is in front. -->
  <nav class="mode" :aria-label="t('mode.label')" :style="{ '--i': video ? 1 : 0 }">
    <span class="mode__thumb" aria-hidden="true" />
    <RouterLink
      :to="href('/')"
      class="mode__opt"
      :aria-current="video ? undefined : 'page'"
    ><Icon name="image" />{{ t('mode.images') }}<span v-if="ws.items.length && video" class="mode__count num">{{ ws.items.length }}</span></RouterLink>
    <RouterLink
      :to="href('/video')"
      class="mode__opt"
      :aria-current="video ? 'page' : undefined"
    ><Icon name="film" />{{ t('mode.video') }}<span v-if="vs.file && !video" class="mode__count mode__count--dot" aria-hidden="true" /></RouterLink>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import Icon from './Icon.vue'
import { href, t } from '@/i18n'
import { useWorkspace } from '@/app/stores/workspace'
import { useVideo } from '@/app/stores/video'

const route = useRoute()
const ws = useWorkspace()
const vs = useVideo()
const video = computed(() => route.meta.mode === 'video')
</script>

<style scoped>
.mode {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  height: 34px;
  padding: 3px;
  border-radius: 10px;
  background: var(--body-lo);
  box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.16);
}

.mode__thumb {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc((100% - 6px) / 2);
  border-radius: 7px;
  background: var(--body-hi);
  box-shadow: inset 0 1px 0 var(--hl), 0 1px 2px var(--shadow);
  transform: translateX(calc(var(--i) * 100%));
  transition: transform 320ms var(--spring);
}

.mode__opt {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 0 14px;
  border-radius: 7px;
  font-size: 13px;
  color: var(--ink-2);
  text-decoration: none;
  white-space: nowrap;
  transition: color 200ms;
}

.mode__opt:hover {
  color: var(--ink);
}

.mode__opt[aria-current='page'] {
  color: var(--ink);
  font-weight: 550;
}

.mode__opt svg {
  width: 16px;
  height: 16px;
  flex: none;
}

/* What waits on the other side: how many images, or a lit dot for an open video. */
.mode__count {
  min-width: 17px;
  height: 17px;
  margin-left: -1px;
  padding: 0 5px;
  border-radius: 9px;
  font-size: 11px;
  font-weight: 600;
  line-height: 17px;
  text-align: center;
  color: var(--ink-2);
  background: color-mix(in srgb, var(--ink) 9%, transparent);
}

.mode__count--dot {
  min-width: 0;
  width: 6px;
  height: 6px;
  padding: 0;
  background: var(--led);
  box-shadow: 0 0 6px color-mix(in srgb, var(--led) 70%, transparent);
}

@media (pointer: coarse) {
  .mode {
    height: 44px;
  }

  .mode__opt {
    font-size: 14.5px;
  }
}
</style>
