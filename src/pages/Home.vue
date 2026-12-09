<template>
  <div
    class="device"
    @dragenter.prevent="onDragEnter"
    @dragover.prevent
    @dragleave="onDragLeave"
    @drop.prevent="onDrop"
  >
    <div class="shell" :class="{ 'shell--empty': empty }">
      <TopBar class="shell__top" :history="!empty" @shortcuts="showShortcuts = true" />

      <main class="stage">
        <div class="bezel" :style="aspect ? { '--aspect': aspect } : undefined">
          <div class="screen" :class="{ 'screen--empty': empty }">
            <CompareView v-if="!empty" :cropping="cropping" @crop-done="cropping = false" />
            <DropIntro v-else @choose="choose" />

            <Transition name="fade">
              <div v-if="dragging" class="drop" aria-hidden="true">
                <p>{{ empty ? t('home.dropFirst') : t('home.dropMore') }}</p>
              </div>
            </Transition>
          </div>
        </div>

        <template v-if="!empty">
          <ResultLine :cropping="cropping" @crop="cropping = !cropping" />
          <Tray @add="choose" />
        </template>
      </main>

      <aside class="controls" :aria-label="t('home.settings')">
        <FormatKeys />
        <QualityKnob />
        <SizeControl />
        <ShiftPanel class="controls__bottom" />
      </aside>

      <!-- The top bar has no room for these on a phone. -->
      <SiteLinks class="phone-links" />
    </div>

    <ShortcutsDialog :open="showShortcuts" @close="showShortcuts = false" />

    <input
      ref="fileInput"
      class="sr-only"
      type="file"
      multiple
      :accept="SUPPORTED_INPUT_ACCEPT"
      tabindex="-1"
      aria-hidden="true"
      @change="onPicked"
    />
  </div>
</template>

<script setup lang="ts">
import { t } from '@/i18n'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import TopBar from '@/components/TopBar.vue'
import CompareView from '@/components/CompareView.vue'
import DropIntro from '@/components/DropIntro.vue'
import ResultLine from '@/components/ResultLine.vue'
import Tray from '@/components/Tray.vue'
import FormatKeys from '@/components/FormatKeys.vue'
import QualityKnob from '@/components/QualityKnob.vue'
import SizeControl from '@/components/SizeControl.vue'
import ShiftPanel from '@/components/ShiftPanel.vue'
import ShortcutsDialog from '@/components/ShortcutsDialog.vue'
import SiteLinks from '@/components/SiteLinks.vue'
import { useRoute, useRouter } from 'vue-router'
import { ALL_FORMATS, PRIMARY_FORMATS } from '@/app/output'
import { sendCommand, shortcutFor, type Command } from '@/app/commands'
import { useWorkspace } from '@/app/stores/workspace'
import { SUPPORTED_INPUT_ACCEPT } from '@/constants/image'

const ws = useWorkspace()
const route = useRoute()
const router = useRouter()
const fileInput = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
const cropping = ref(false)
const showShortcuts = ref(false)
const empty = computed(() => !ws.items.length)
/** On a phone the screen takes the picture's shape, so a wide photo isn't a strip in a tall box. */
const aspect = computed(() => {
  const it = ws.selected
  if (!it?.width || !it.height) return null
  const turned = cropping.value && it.edits.rotation % 180 !== 0
  return turned ? it.width / it.height : it.height / it.width
})
let dragDepth = 0

function choose() {
  fileInput.value?.click()
}

function onPicked(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (files.length) void ws.addFiles(files)
}

function hasFiles(event: DragEvent) {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files')
}

function onDragEnter(event: DragEvent) {
  if (!hasFiles(event)) return
  dragDepth++
  dragging.value = true
}

function onDragLeave() {
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) dragging.value = false
}

function onDrop(event: DragEvent) {
  dragDepth = 0
  dragging.value = false
  const files = Array.from(event.dataTransfer?.files ?? [])
  if (files.length) void ws.addFiles(files)
}

function onPaste(event: ClipboardEvent) {
  const target = event.target instanceof Element ? event.target : null
  if (target?.closest('input, textarea, [contenteditable="true"]')) return
  const files = Array.from(event.clipboardData?.files ?? [])
  if (!files.length) return
  event.preventDefault()
  void ws.addFiles(files)
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    if (showShortcuts.value) showShortcuts.value = false
    else if (cropping.value) cropping.value = false
    return
  }
  const command = shortcutFor(event)?.command
  if (!command) return
  const target = event.target instanceof Element ? event.target : null
  // ⌘S saves the images from anywhere, instead of the browser saving the page.
  if (command !== 'download-all' && target?.closest('input, textarea, select, [role="dialog"]')) return
  if (run(command, event, target)) event.preventDefault()
}

/** Run a shortcut's command. Home runs the ones about the workspace; components run the rest. */
function run(command: Command, event: KeyboardEvent, target: Element | null): boolean {
  switch (command) {
    case 'add':
      choose()
      return true
    case 'shortcuts':
      showShortcuts.value = !showShortcuts.value
      return true
    case 'format': {
      const f = PRIMARY_FORMATS[Number(event.key) - 1]
      if (f) ws.updateSettings({ format: f.id })
      return true
    }
    case 'quality': {
      const q = ws.settings.quality + (event.key === ']' ? 5 : -5)
      ws.updateSettings({ quality: Math.max(1, Math.min(100, Math.round(q / 5) * 5 || 1)) })
      return true
    }
    case 'undo':
    case 'redo':
      if (cropping.value) return false
      if (command === 'undo') ws.undo()
      else ws.redo()
      return true
    case 'download-all':
      // Holding the keys down saves once.
      if (!event.repeat) sendCommand(command)
      return true
    case 'crop':
      if (empty.value) return false
      cropping.value = !cropping.value
      return true
    case 'step':
      // Sliders and radio groups use the arrows themselves.
      if (ws.items.length < 2 || cropping.value || target?.closest('[role="slider"], [role="radiogroup"]')) return false
      ws.selectOffset(event.key === 'ArrowRight' ? 1 : -1)
      return true
    case 'remove':
      if (!target?.closest('[role="option"]') || !ws.selected) return false
      void ws.remove(ws.selected.id)
      return true
    case 'copy':
      // With text selected, ⌘C copies the text.
      if (empty.value || window.getSelection()?.toString()) return false
      sendCommand(command)
      return true
    default:
      if (empty.value || cropping.value) return false
      sendCommand(command)
      return true
  }
}

watch(() => ws.selected?.id, () => {
  cropping.value = false
})

/* A guide's button opens the converter set up for it: /?to=jpeg, /?to=webp&mode=lossless. */
function applyPreset() {
  const { to, mode } = route.query
  const format = ALL_FORMATS.find(f => f.id === to)?.id
  if (!format) return
  ws.updateSettings({ format, ...(mode === 'lossless' ? { qualityMode: 'lossless' as const } : {}) })
  void router.replace({ query: {} })
}

onMounted(() => {
  applyPreset()
  window.addEventListener('paste', onPaste)
  window.addEventListener('keydown', onKey)
  void ws.restore()
})

onBeforeUnmount(() => {
  window.removeEventListener('paste', onPaste)
  window.removeEventListener('keydown', onKey)
})
</script>

<style scoped>
.stage {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  min-height: 0;
}

.bezel {
  flex: 1;
}

.screen {
  overflow: hidden;
}

.drop {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: grid;
  place-items: center;
  background: rgb(10 10 10 / 0.82);
  pointer-events: none;
}

.drop::after {
  content: '';
  position: absolute;
  inset: 10px;
  border: 1.5px dashed rgb(255 255 255 / 0.4);
  border-radius: 6px;
}

.drop p {
  font-size: 15px;
  font-weight: 550;
  color: var(--screen-ink);
}

.controls {
  display: flex;
  flex-direction: column;
  gap: 30px;
  min-height: 0;
  /* Room inside the scroll box for focus rings and key shadows, taken back outside. */
  margin: -4px -10px -12px -4px;
  padding: 4px 10px 12px 4px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) transparent;
}

/* Shorter screens: the column tightens so everything still fits without scrolling. */
@media (min-width: 901px) and (max-height: 940px) {
  .controls {
    gap: 16px;
  }
}

@media (min-width: 901px) and (max-height: 760px) {
  .controls {
    gap: 12px;
  }
}

.controls__bottom {
  margin-top: auto;
}

.phone-links {
  display: none;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 160ms var(--ease);
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* Phone and small tablet: one column that scrolls, with the download key docked below. */
@media (max-width: 900px) {
  .shell {
    display: block;
    padding-bottom: 112px;
  }

  .shell--empty {
    padding-bottom: 32px;
  }

  .stage {
    margin-bottom: 32px;
  }

  /* The picture fills the width, with room above for the labels and below for the zoom keys. */
  .bezel {
    flex: none;
    height: clamp(300px, 52vh, 480px);
  }

  .bezel[style] {
    height: clamp(240px, calc((100vw - 32px - 14px - 24px) * var(--aspect) + 112px), min(60vh, 560px));
  }

  .shell--empty .bezel {
    height: auto;
  }

  .controls {
    overflow: visible;
  }

  .controls__bottom {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 30;
    padding: 12px 16px calc(14px + env(safe-area-inset-bottom));
    background: var(--body);
    box-shadow: 0 -1px 0 var(--line);
  }

  .phone-links {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 22px;
    margin-top: 40px;
    padding-top: 18px;
    font-size: 14px;
    border-top: 1px solid var(--line);
  }

  .phone-links :deep(.link) {
    padding: 8px 0;
  }

  .shell--empty .controls__bottom {
    position: static;
    padding: 0;
    box-shadow: none;
  }
}
</style>
