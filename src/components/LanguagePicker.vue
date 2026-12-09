<template>
  <div ref="root" class="lang">
    <button
      ref="trigger"
      v-tip="open ? null : t('nav.language')"
      class="tool lang__trigger"
      type="button"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-label="`${t('nav.language')}: ${LOCALE_NAMES[locale]}`"
      @click="toggle"
      @keydown.down.prevent="openAt(index(locale))"
      @keydown.up.prevent="openAt(index(locale))"
    >
      <Flag :code="locale" />
      <span class="lang__code">{{ locale.toUpperCase() }}</span>
    </button>

    <Transition name="menu">
      <div v-if="open" class="menu" role="menu" :aria-label="t('nav.language')" @keydown="onKey">
        <button
          v-for="(code, i) in LOCALES"
          :key="code"
          :ref="(el) => (items[i] = el as HTMLButtonElement | null)"
          class="menu__item"
          type="button"
          role="menuitemradio"
          :aria-checked="code === locale"
          :lang="LOCALE_TAGS[code]"
          :tabindex="i === focused ? 0 : -1"
          @click="choose(code)"
          @pointermove="focus(i)"
        >
          <Flag :code="code" />
          <span class="menu__name">{{ LOCALE_NAMES[code] }}</span>
          <span class="led" />
        </button>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Flag from './Flag.vue'
import { LOCALES, LOCALE_NAMES, LOCALE_TAGS, locale, localizePath, rememberLocale, t, type Locale } from '@/i18n'

/*
 * The language menu: a small panel under its key, in the same body as the other panels, with the
 * current language lit. Arrow keys move through it, Enter picks, Escape or a click outside closes it.
 */

const route = useRoute()
const router = useRouter()
const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const items = ref<(HTMLButtonElement | null)[]>([])
const open = ref(false)
const focused = ref(0)

const index = (code: Locale) => LOCALES.indexOf(code)

function focus(i: number) {
  focused.value = (i + LOCALES.length) % LOCALES.length
  items.value[focused.value]?.focus({ preventScroll: true })
}

async function openAt(i: number) {
  open.value = true
  await nextTick()
  focus(i)
}

function close(returnFocus = false) {
  open.value = false
  if (returnFocus) trigger.value?.focus()
}

function toggle() {
  if (open.value) close()
  else void openAt(index(locale.value))
}

function choose(code: Locale) {
  close(true)
  if (code === locale.value) return
  rememberLocale(code)
  void router.push({ path: localizePath(route.path, code), query: route.query, hash: route.hash })
}

function onKey(event: KeyboardEvent) {
  const moves: Record<string, number> = { ArrowDown: focused.value + 1, ArrowUp: focused.value - 1, Home: 0, End: LOCALES.length - 1 }
  if (event.key in moves) {
    event.preventDefault()
    focus(moves[event.key]!)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close(true)
  } else if (event.key === 'Tab') {
    close()
  }
}

function onOutside(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node)) close()
}

watch(open, (on) => {
  if (on) document.addEventListener('pointerdown', onOutside)
  else document.removeEventListener('pointerdown', onOutside)
})

onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutside))
</script>

<style scoped>
.lang {
  position: relative;
}

.lang__trigger {
  width: auto;
  gap: 7px;
  display: flex;
  padding: 0 8px;
}

.lang__code {
  font-size: 12px;
  font-weight: 550;
  letter-spacing: 0.04em;
}

.menu {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 50;
  display: grid;
  gap: 2px;
  width: 176px;
  padding: 6px;
  border-radius: 12px;
  background: var(--body-hi);
  box-shadow: inset 0 1px 0 var(--hl), 0 0 0 0.5px var(--cap-seam), 0 16px 40px -12px var(--shadow);
  transform-origin: 100% 0;
}

.menu__item {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 36px;
  padding: 0 10px;
  border-radius: 8px;
  font-size: 13.5px;
  color: var(--ink-2);
  text-align: left;
  transition: background-color 120ms, color 120ms;
}

.menu__item:focus-visible,
.menu__item:focus {
  outline: none;
  color: var(--ink);
  background: color-mix(in srgb, var(--ink) 7%, transparent);
}

.menu__item[aria-checked='true'] {
  color: var(--ink);
  font-weight: 550;
}

.menu__name {
  flex: 1;
}

.menu-enter-active,
.menu-leave-active {
  transition: opacity 120ms, transform 200ms var(--spring);
}

.menu-enter-from,
.menu-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.97);
}

@media (pointer: coarse) {
  .menu {
    width: 200px;
  }

  .menu__item {
    height: 44px;
    font-size: 15px;
  }
}
</style>
