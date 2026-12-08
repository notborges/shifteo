import { onBeforeUnmount, ref, watch, type Ref } from 'vue'

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** A number that glides to each new value instead of jumping. */
export function useTweened(source: () => number, duration = 420): Ref<number> {
  const value = ref(source())
  let raf = 0
  watch(source, (to) => {
    cancelAnimationFrame(raf)
    const from = value.value
    if (reduced() || from === to) {
      value.value = to
      return
    }
    const start = performance.now()
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      value.value = from + (to - from) * eased
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
  })
  onBeforeUnmount(() => cancelAnimationFrame(raf))
  return value
}

/** Restart a one-shot CSS animation class on an element. */
export function replay(el: Element | null | undefined, className: string) {
  if (!el) return
  el.classList.remove(className)
  void (el as HTMLElement).offsetWidth
  el.classList.add(className)
  el.addEventListener('animationend', () => el.classList.remove(className), { once: true })
}
