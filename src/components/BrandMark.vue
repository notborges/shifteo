<template>
  <!--
    A picture split down the middle, like the compare view: raw pixels on the left (the
    checkerboard of an image editor), the finished, smooth result on the right.
  -->
  <svg class="brand-mark" viewBox="0 0 24 24" aria-hidden="true">
    <defs>
      <clipPath :id="clip">
        <path d="M11.25 2.5H7.5a5 5 0 0 0-5 5v9a5 5 0 0 0 5 5h3.75z" />
      </clipPath>
    </defs>
    <g :clip-path="`url(#${clip})`" class="brand-mark__pixels">
      <rect x="2.5" y="2.5" width="4.375" height="4.75" class="on" />
      <rect x="6.875" y="2.5" width="4.375" height="4.75" />
      <rect x="2.5" y="7.25" width="4.375" height="4.75" />
      <rect x="6.875" y="7.25" width="4.375" height="4.75" class="on" />
      <rect x="2.5" y="12" width="4.375" height="4.75" class="on" />
      <rect x="6.875" y="12" width="4.375" height="4.75" />
      <rect x="2.5" y="16.75" width="4.375" height="4.75" />
      <rect x="6.875" y="16.75" width="4.375" height="4.75" class="on" />
    </g>
    <path d="M12.75 2.5h3.75a5 5 0 0 1 5 5v9a5 5 0 0 1-5 5h-3.75z" class="brand-mark__result" />
  </svg>
</template>

<script setup lang="ts">
import { useId } from 'vue'

const clip = `brand-clip-${useId()}`
</script>

<style scoped>
.brand-mark {
  width: 22px;
  height: 22px;
  flex: none;
  fill: currentColor;
}

.brand-mark__pixels rect {
  opacity: 0.2;
}

.brand-mark__pixels rect.on {
  opacity: 0.6;
}
</style>
