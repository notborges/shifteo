<template>
  <Teleport to="body">
    <!-- Two live regions, so an error interrupts a screen reader and a confirmation waits its turn. -->
    <div class="toasts">
      <div v-for="kind in KINDS" :key="kind" :role="kind === 'error' ? 'alert' : 'status'" class="toasts__region">
        <TransitionGroup name="toast">
          <div v-for="toast in toasts.filter(t => t.type === kind)" :key="toast.id" class="toast" :class="`toast--${kind}`">
            <span class="toast__light" aria-hidden="true" />
            <div class="toast__text">
              <p class="toast__title">{{ toast.title }}</p>
              <p v-if="toast.message" class="toast__body">{{ toast.message }}</p>
            </div>
            <button class="toast__close" type="button" :aria-label="t('toast.dismiss')" @click="store.remove(toast.id)">
              <Icon name="x" />
            </button>
          </div>
        </TransitionGroup>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { t } from '@/i18n'
import { storeToRefs } from 'pinia'
import Icon from './Icon.vue'
import { useToastStore, type ToastType } from '@/app/stores/toast'

const KINDS: ToastType[] = ['error', 'success']
const store = useToastStore()
const { toasts } = storeToRefs(store)
</script>

<style scoped>
.toasts {
  position: fixed;
  bottom: 20px;
  left: 50%;
  z-index: 1000;
  display: grid;
  gap: 8px;
  width: min(400px, calc(100vw - 32px));
  transform: translateX(-50%);
}

.toasts__region {
  display: grid;
  gap: 8px;
}

/* The same dark card as the tooltips, with a status light like the keys. */
.toast {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 10px 12px 14px;
  border-radius: 12px;
  color: var(--tip-ink);
  background: var(--tip-bg);
  box-shadow: 0 12px 32px -10px var(--shadow);
}

.toast__light {
  flex: none;
  width: 7px;
  height: 7px;
  margin-top: 6px;
  border-radius: 50%;
}

.toast--success .toast__light {
  background: var(--led);
  box-shadow: 0 0 6px color-mix(in srgb, var(--led) 70%, transparent);
}

.toast--error .toast__light {
  background: var(--bad);
  box-shadow: 0 0 6px color-mix(in srgb, var(--bad) 70%, transparent);
}

.toast__text {
  flex: 1;
  min-width: 0;
}

.toast__title {
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1.35;
}

.toast__body {
  margin-top: 2px;
  font-size: 13px;
  line-height: 1.45;
  color: var(--tip-ink-2);
  overflow-wrap: anywhere;
}

.toast__close {
  display: grid;
  flex: none;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  color: var(--tip-ink-2);
  transition: color 150ms;
}

.toast__close:hover {
  color: var(--tip-ink);
}

.toast__close svg {
  width: 14px;
  height: 14px;
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 180ms var(--ease), transform 180ms var(--ease);
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
</style>
