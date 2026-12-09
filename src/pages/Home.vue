<template>
  <div
    class="device"
    @dragenter.prevent="onDragEnter"
    @dragover.prevent
    @dragleave="onDragLeave"
    @drop.prevent="onDrop"
  >
    <div class="shell" :class="{ 'shell--empty': empty }">
      <TopBar class="shell__top" :history="video ? vs.ready.length > 0 : !empty" modes @shortcuts="showShortcuts = true" />
      <ModeSwitch class="phone-mode" />

      <main class="stage">
        <div class="bezel" :style="aspect ? { '--aspect': aspect } : undefined">
          <div class="screen" :class="{ 'screen--empty': empty }">
            <template v-if="video">
              <VideoView v-if="vs.file" @choose="choose" />
              <DropIntro v-else kind="video" @choose="choose" />
            </template>
            <template v-else>
              <CompareView v-if="!empty" :cropping="cropping" @crop-done="cropping = false" />
              <DropIntro v-else @choose="choose" />
            </template>

            <Transition name="fade">
              <div v-if="dragging" class="drop" aria-hidden="true">
                <p>{{ dropLabel }}</p>
              </div>
            </Transition>
          </div>
        </div>

        <template v-if="video && vs.file">
          <VideoBar @choose="choose" />
          <VideoTray v-if="vs.clips.length > 1" @add="choose" />
        </template>
        <template v-else-if="!video && !empty">
          <ResultLine :cropping="cropping" @crop="cropping = !cropping" />
          <Tray @add="choose" />
        </template>
      </main>

      <aside class="controls" :aria-label="t('home.settings')">
        <template v-if="video">
          <VideoFormat />
          <VideoQuality />
          <VideoResolution />
          <VideoShift class="controls__bottom" />
        </template>
        <template v-else>
          <FormatKeys />
          <QualityKnob />
          <SizeControl />
          <ShiftPanel class="controls__bottom" />
        </template>
      </aside>

      <!-- The top bar has no room for these on a phone. -->
      <SiteLinks class="phone-links" />
    </div>

    <ShortcutsDialog :open="showShortcuts" :video="video" @close="showShortcuts = false" />

    <input
      ref="fileInput"
      class="sr-only"
      type="file"
      multiple
      :accept="video ? VIDEO_ACCEPT : SUPPORTED_INPUT_ACCEPT"
      tabindex="-1"
      aria-hidden="true"
      @change="onPicked"
    />
  </div>
</template>

<script setup lang="ts">
import { href, t } from '@/i18n'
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
import ModeSwitch from '@/components/ModeSwitch.vue'
import VideoView from '@/components/video/VideoView.vue'
import VideoBar from '@/components/video/VideoBar.vue'
import VideoTray from '@/components/video/VideoTray.vue'
import VideoFormat from '@/components/video/VideoFormat.vue'
import VideoQuality from '@/components/video/VideoQuality.vue'
import VideoResolution from '@/components/video/VideoResolution.vue'
import VideoShift from '@/components/video/VideoShift.vue'
import { useRoute, useRouter } from 'vue-router'
import { ALL_FORMATS, PRIMARY_FORMATS } from '@/app/output'
import { sendCommand, shortcutFor, type Command } from '@/app/commands'
import { useWorkspace } from '@/app/stores/workspace'
import { useVideo } from '@/app/stores/video'
import { useToastStore } from '@/app/stores/toast'
import { SUPPORTED_INPUT_ACCEPT } from '@/constants/image'
import { VIDEO_ACCEPT, VIDEO_FORMATS, isGifFile, isVideoFile } from '@/app/video/plan'
import { isAnimatedGif } from '@/app/gif'

const ws = useWorkspace()
const vs = useVideo()
const route = useRoute()
const router = useRouter()
const fileInput = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
const cropping = ref(false)
const showShortcuts = ref(false)
/** The video page: the same device, working on one video instead of images. */
const video = computed(() => route.meta.mode === 'video')
const empty = computed(() => (video.value ? !vs.file : !ws.items.length))
const dropLabel = computed(() => {
  if (video.value) return vs.file ? t('video.dropMore') : t('video.drop')
  return empty.value ? t('home.dropFirst') : t('home.dropMore')
})
/** On a phone the screen takes the picture's shape, so a wide photo isn't a strip in a tall box. */
const aspect = computed(() => {
  if (video.value) return vs.info ? vs.info.height / vs.info.width : null
  const it = ws.selected
  if (!it?.width || !it.height) return null
  const turned = cropping.value && it.edits.rotation % 180 !== 0
  return turned ? it.width / it.height : it.height / it.width
})
let dragDepth = 0

function choose() {
  fileInput.value?.click()
}

/**
 * Files from anywhere (picked, dropped, pasted) go where they belong: a video opens on the video
 * page, and images join the images, whichever page is in front.
 */
async function take(files: File[]) {
  // A GIF that moves is worked on as a video; a still one is a picture.
  const moving = new Set(await Promise.all(files.filter(isGifFile).map(async f => ((await isAnimatedGif(f)) ? f : null))))
  const isClip = (f: File) => isVideoFile(f) || moving.has(f)
  const videos = files.filter(isClip)
  const images = files.filter(f => !isClip(f))
  const toast = useToastStore()
  if (videos.length) {
    void vs.addFiles(videos)
    if (!video.value) void router.push(href('/video'))
  }
  if (images.length) {
    void ws.addFiles(images)
    if (videos.length) toast.success(t('video.imagesWaiting', { n: images.length }))
    else if (video.value) void router.push(href('/'))
  }
}

function onPicked(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (files.length) void take(files)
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
  if (files.length) void take(files)
}

function onPaste(event: ClipboardEvent) {
  const target = event.target instanceof Element ? event.target : null
  if (target?.closest('input, textarea, [contenteditable="true"]')) return
  const files = Array.from(event.clipboardData?.files ?? [])
  if (!files.length) return
  event.preventDefault()
  void take(files)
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
  if (video.value) return runVideo(command, event)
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

/** The video page has its own few: the rest are about images. */
function runVideo(command: Command, event: KeyboardEvent): boolean {
  switch (command) {
    // O sets where the video ends here; it doesn't open files.
    case 'shortcuts':
      showShortcuts.value = !showShortcuts.value
      return true
    case 'format': {
      const format = vs.formats[Number(event.key) - 1]
      if (format && vs.file) vs.pickFormat(format)
      return !!format
    }
    case 'undo':
    case 'redo':
      if (vs.status !== 'ready') return false
      if (command === 'undo') vs.undo()
      else vs.redo()
      return true
    case 'quality': {
      if (!vs.file) return false
      const q = vs.settings.quality + (event.key === ']' ? 5 : -5)
      vs.updateSettings({ quality: Math.max(1, Math.min(100, Math.round(q / 5) * 5 || 1)) })
      return true
    }
    case 'download-all':
      if (!event.repeat && vs.file) sendCommand(command)
      return true
    case 'zoom':
      if (!vs.file) return false
      sendCommand(command)
      return true
    default:
      return false
  }
}

watch(() => ws.selected?.id, () => {
  cropping.value = false
})

/* A guide's button opens the converter set up for it: /?to=jpeg, /?to=webp&mode=lossless. */
function applyPreset() {
  if (video.value) {
    // /video?to=mp4, /video?to=hevc&mode=copy: a guide's button sets the video page up the same way.
    const { to, mode } = route.query
    const format = VIDEO_FORMATS.find(f => f === to)
    if (!format) return
    vs.updateSettings({ format, ...(mode === 'copy' ? { qualityMode: 'copy' as const } : {}) })
    void router.replace({ query: {} })
    return
  }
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
  // On the video page, find out which formats this device makes before a video comes.
  if (video.value) void vs.probeDevice()
})

watch(video, (on) => {
  if (on) void vs.probeDevice()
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

.phone-links,
.phone-mode {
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

  .phone-mode {
    display: grid;
    margin-bottom: 16px;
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
