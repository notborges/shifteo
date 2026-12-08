<template>
  <!-- The same device as the workspace: the page is read on its screen, and the side column is its index. -->
  <div class="device">
    <div class="shell">
      <TopBar class="shell__top" :shortcuts="false" />

      <main class="stage">
        <div class="bezel">
          <div ref="screen" class="screen">
            <article class="doc">
              <slot />
            </article>
          </div>
        </div>
      </main>

      <aside class="side" :aria-label="`About ${title}`">
        <div class="side__head">
          <h1 class="side__title">{{ title }}</h1>
          <p class="side__lede">{{ lede }}</p>
        </div>

        <nav v-if="sections.length" class="index" aria-label="On this page">
          <a
            v-for="s in sections"
            :key="s.id"
            :href="`#${s.id}`"
            class="index__row"
            :aria-current="current === s.id ? 'location' : undefined"
            @click.prevent="go(s.id)"
          >
            <span class="led" :class="{ 'led--on': current === s.id }" />
            {{ s.title }}
          </a>
        </nav>

        <div class="side__bottom">
          <RouterLink to="/" class="back">
            <Icon name="arrow-left" />
            <span>Back to Shifteo</span>
          </RouterLink>
          <p class="side__maker">
            Made by <a :href="MAKER_URL" target="_blank" rel="noopener">Pedro Borges</a> as part of
            <a :href="MOSI_URL" target="_blank" rel="noopener">mosi</a>.
            <a :href="ISSUES_URL" target="_blank" rel="noopener">Report a bug</a>
          </p>
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import Icon from './Icon.vue'
import TopBar from './TopBar.vue'
import { ISSUES_URL, MAKER_URL, MOSI_URL } from '@/constants/site'

const props = defineProps<{ title: string; lede: string; sections: { id: string; title: string }[] }>()

const screen = ref<HTMLElement | null>(null)
const current = ref(props.sections[0]?.id ?? '')

// A section picked from the index stays lit while the screen scrolls to it.
let pinnedUntil = 0

function go(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  current.value = id
  pinnedUntil = performance.now() + 900
  el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  history.replaceState(history.state, '', `#${id}`)
}

/* The index follows the reading: the lit section is the last heading above the top third of the screen. */
function follow() {
  const root = screen.value
  if (!root || performance.now() < pinnedUntil) return
  const scroller = root.scrollHeight > root.clientHeight ? root : null
  const line = scroller ? root.getBoundingClientRect().top + root.clientHeight / 3 : window.innerHeight / 3
  let id = props.sections[0]?.id ?? ''
  for (const s of props.sections) {
    const el = document.getElementById(s.id)
    if (el && el.getBoundingClientRect().top <= line) id = s.id
  }
  // At the very end, the last section is the one being read.
  const atEnd = scroller
    ? root.scrollTop + root.clientHeight >= root.scrollHeight - 4
    : window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4
  if (atEnd && props.sections.length) id = props.sections[props.sections.length - 1]!.id
  current.value = id
}

onMounted(() => {
  screen.value?.addEventListener('scroll', follow, { passive: true })
  window.addEventListener('scroll', follow, { passive: true })
  const hash = location.hash.slice(1)
  if (hash && props.sections.some(s => s.id === hash)) requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView())
  follow()
})

onBeforeUnmount(() => {
  screen.value?.removeEventListener('scroll', follow)
  window.removeEventListener('scroll', follow)
})
</script>

<style scoped>
.stage {
  min-width: 0;
  min-height: 0;
}

.bezel {
  height: 100%;
}

.screen {
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: rgb(255 255 255 / 0.18) transparent;
}

/* Reading on the screen */
.doc {
  max-width: 760px;
  margin: 0 auto;
  padding: 56px clamp(28px, 5vw, 64px) 88px;
}

/* The one sentence a page opens with, set large. */
.doc :slotted(.statement) {
  max-width: 14em;
  margin: 0 0 36px;
  font-size: clamp(30px, 3.2vw, 42px);
  font-weight: 600;
  font-stretch: 92%;
  letter-spacing: -0.025em;
  line-height: 1.05;
  color: var(--screen-ink);
  text-wrap: balance;
}

.doc :slotted(h2) {
  margin-top: 44px;
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.01em;
  scroll-margin-top: 28px;
}

.doc :slotted(h2:first-child),
.doc :slotted(.plate + h2) {
  margin-top: 0;
}

.doc :slotted(p) {
  margin-top: 10px;
  font-size: 15.5px;
  line-height: 1.65;
  color: rgb(236 236 231 / 0.84);
}

.doc :slotted(a) {
  color: var(--screen-ink);
  text-decoration-color: rgb(255 255 255 / 0.35);
  text-underline-offset: 3px;
  transition: text-decoration-color 150ms;
}

.doc :slotted(a:hover) {
  text-decoration-color: currentColor;
}

/* A spec plate: the short answers before the long ones. */
.doc :slotted(.plate) {
  display: grid;
  margin-bottom: 52px;
  font-size: 15px;
  line-height: 1.45;
}

.doc :slotted(.plate > div) {
  display: grid;
  grid-template-columns: 112px 1fr;
  gap: 16px;
  padding: 13px 0;
  border-top: 1px solid rgb(255 255 255 / 0.09);
}

.doc :slotted(.plate > div:last-child) {
  border-bottom: 1px solid rgb(255 255 255 / 0.09);
}

.doc :slotted(.plate dt) {
  color: var(--screen-ink-2);
}

/* The side column: what this is, where you are, and the way back. */
.side {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
}

.side__title {
  font-size: 30px;
  font-weight: 600;
  font-stretch: 92%;
  letter-spacing: -0.025em;
  line-height: 1.05;
}

.side__lede {
  margin-top: 10px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--ink-2);
}

.index {
  display: grid;
  margin-top: 28px;
  border-top: 1px solid var(--line);
}

.index__row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 2px;
  font-size: 13.5px;
  color: var(--ink-2);
  text-decoration: none;
  border-bottom: 1px solid var(--line);
  transition: color 150ms;
}

.index__row:hover,
.index__row[aria-current] {
  color: var(--ink);
}

.side__bottom {
  display: grid;
  gap: 16px;
  margin-top: auto;
  padding-top: 28px;
}

.back {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 56px;
  padding: 0 18px;
  border-radius: 12px;
  font-size: 15px;
  font-weight: 600;
  color: var(--on-signal);
  text-decoration: none;
  background: var(--signal);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.16),
    0 3px 0 var(--signal-press),
    0 8px 16px -8px var(--shadow);
  transition: transform 80ms var(--ease), box-shadow 80ms var(--ease);
}

.back svg {
  width: 18px;
  height: 18px;
}

.back:active {
  transform: translateY(3px);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.1), 0 0 0 var(--signal-press), 0 2px 6px -4px var(--shadow);
}

.side__maker {
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--ink-3);
}

.side__maker a {
  color: var(--ink-2);
  text-underline-offset: 2px;
}

.side__maker a:hover {
  color: var(--ink);
}

.side__maker a:last-child {
  margin-left: 6px;
}

/* Phone and small tablet: the title first, then the screen grows with the text. */
@media (max-width: 900px) {
  .shell {
    display: flex;
    flex-direction: column;
    padding-bottom: 32px;
  }

  .side {
    display: contents;
  }

  .side__head {
    order: 1;
    margin-bottom: 20px;
  }

  .index {
    display: none;
  }

  .stage {
    order: 2;
  }

  .screen {
    height: auto;
    overflow: visible;
  }

  .doc {
    padding: 32px 20px 44px;
  }

  .doc :slotted(.statement) {
    margin-bottom: 24px;
  }

  .doc :slotted(.plate > div) {
    grid-template-columns: 84px 1fr;
    gap: 12px;
  }

  .side__bottom {
    order: 3;
    margin-top: 0;
  }
}
</style>
