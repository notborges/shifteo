<template>
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    v-html="PATHS[name]"
  />
</template>

<script setup lang="ts">
/* Drawn on a 20px grid with a 1.6 stroke, to match the weight of the type. */
const PATHS = {
  'rotate-left': '<path d="M4.5 8.5A6 6 0 1 1 5 13"/><path d="M4 4.5v4h4"/>',
  'rotate-right': '<path d="M15.5 8.5A6 6 0 1 0 15 13"/><path d="M16 4.5v4h-4"/>',
  'flip-h': '<path d="M10 3v14" stroke-dasharray="0 3"/><path d="M7.5 5.5v9H3z"/><path d="M12.5 5.5v9H17z" fill="currentColor"/>',
  'flip-v': '<g transform="rotate(90 10 10)"><path d="M10 3v14" stroke-dasharray="0 3"/><path d="M7.5 5.5v9H3z"/><path d="M12.5 5.5v9H17z" fill="currentColor"/></g>',
  crop: '<path d="M5.5 2.5v11a1 1 0 0 0 1 1h11"/><path d="M2.5 5.5h11a1 1 0 0 1 1 1v11"/>',
  effects: '<g fill="currentColor" stroke="none"><circle cx="4.5" cy="4.5" r=".9"/><circle cx="10" cy="4.5" r=".7"/><circle cx="15.5" cy="4.5" r=".5"/><circle cx="4.5" cy="10" r="1.7"/><circle cx="10" cy="10" r="1.3"/><circle cx="15.5" cy="10" r=".9"/><circle cx="4.5" cy="15.5" r="2.5"/><circle cx="10" cy="15.5" r="2"/><circle cx="15.5" cy="15.5" r="1.4"/></g>',
  adjust: '<path d="M3.5 6h7M15.5 6h1M3.5 14h2M9.5 14h7"/><circle cx="13" cy="6" r="2"/><circle cx="7.5" cy="14" r="2"/>',
  download: '<path d="M10 3v9.5"/><path d="m6 8.5 4 4 4-4"/><path d="M3.5 14.5v1a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-1"/>',
  share: '<path d="M10 2.5v10"/><path d="m6.5 6 3.5-3.5L13.5 6"/><path d="M7 9H5.5a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-6a1 1 0 0 0-1-1H13"/>',
  undo: '<path d="M7.5 5 4 8.5 7.5 12"/><path d="M4.5 8.5h7a4.5 4.5 0 0 1 0 9H9"/>',
  redo: '<path d="m12.5 5 3.5 3.5-3.5 3.5"/><path d="M15.5 8.5h-7a4.5 4.5 0 0 0 0 9H11"/>',
  plus: '<path d="M10 4v12M4 10h12"/>',
  'arrow-left': '<path d="M16 10H4.5"/><path d="m9 5.5-4.5 4.5L9 14.5"/>',
  'arrow-right': '<path d="M4 10h11.5"/><path d="m11 5.5 4.5 4.5-4.5 4.5"/>',
  x: '<path d="m5 5 10 10M15 5 5 15"/>',
  lock: '<rect x="4" y="8.5" width="12" height="8.5" rx="2"/><path d="M6.75 8.5V6.25a3.25 3.25 0 0 1 6.5 0V8.5"/>',
  grip: '<path d="M7.5 6 3.5 10l4 4M12.5 6l4 4-4 4"/>',
  sun: '<circle cx="10" cy="10" r="3.25"/><path d="M10 2.5v1.5M10 16v1.5M2.5 10H4M16 10h1.5M4.7 4.7l1.06 1.06M14.24 14.24l1.06 1.06M4.7 15.3l1.06-1.06M14.24 5.76l1.06-1.06"/>',
  moon: '<path d="M16 12.2A6.5 6.5 0 0 1 7.8 4a6.5 6.5 0 1 0 8.2 8.2z"/>',
  alert: '<circle cx="10" cy="10" r="7"/><path d="M10 6.5v4M10 13.5v.01"/>',
  check: '<path d="m4.5 10.5 3.5 3.5 7.5-8"/>',
  keyboard: '<rect x="2.5" y="5" width="15" height="10" rx="2"/><path d="M6 8.5h.01M9 8.5h.01M12 8.5h.01M15 8.5h-.99M7 12h6"/>',
  'check-small': '<path d="m5.5 10.5 3 3 6-7"/>',
  swap: '<path d="M3.5 7.5h13l-3-3M16.5 12.5h-13l3 3"/>',
  copy: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M13 4.5a1.5 1.5 0 0 0-1.5-1.5h-7A1.5 1.5 0 0 0 3 4.5v7A1.5 1.5 0 0 0 4.5 13"/>',
  image: '<rect x="2.5" y="4" width="15" height="12" rx="2"/><circle cx="7" cy="8.5" r="1.25"/><path d="m3 14.5 4.25-4 3 2.75 2.5-2.25 4.25 3.75"/>',
  film: '<rect x="2.5" y="4" width="15" height="12" rx="2"/><path d="M6 4v12M14 4v12M2.5 8h3.5M2.5 12h3.5M14 8h3.5M14 12h3.5"/>',
  play: '<path d="M6.5 4.6v10.8a.6.6 0 0 0 .9.5l8.6-5.4a.6.6 0 0 0 0-1L7.4 4.1a.6.6 0 0 0-.9.5z" fill="currentColor"/>',
  pause: '<rect x="5.5" y="4.5" width="3" height="11" rx=".75" fill="currentColor" stroke="none"/><rect x="11.5" y="4.5" width="3" height="11" rx=".75" fill="currentColor" stroke="none"/>',
  'mark-in': '<path d="M8.5 3.5h-3v13h3"/><path d="M11 10h5.5"/><path d="m13.5 7.5-2.5 2.5 2.5 2.5"/>',
  'mark-out': '<path d="M11.5 3.5h3v13h-3"/><path d="M9 10H3.5"/><path d="m6.5 7.5 2.5 2.5-2.5 2.5"/>',
  speaker: '<path d="M3.5 8v4h3l4 3.5v-11l-4 3.5z"/><path d="M13.5 7.5a3.5 3.5 0 0 1 0 5M15.75 5.25a6.5 6.5 0 0 1 0 9.5"/>',
  'speaker-off': '<path d="M3.5 8v4h3l4 3.5v-11l-4 3.5z"/><path d="m13.5 8 4 4M17.5 8l-4 4"/>'
} as const

export type IconName = keyof typeof PATHS

defineProps<{ name: IconName }>()
</script>
