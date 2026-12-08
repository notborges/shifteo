import type { Directive } from 'vue'

/*
  One shared tooltip for the whole app. It waits a beat before showing,
  then appears instantly while you move between neighbouring controls,
  and shows the keyboard shortcut when there is one.
*/

export type TipValue = string | { text: string; keys?: string[]; hint?: string } | null | undefined

interface TipState {
  value: TipValue
  enter: () => void
  leave: () => void
  focus: () => void
}

/** How long the pointer rests on a control before its tip shows. */
const SHOW_DELAY_MS = 450
/** After a tip hides, how long the next one shows straight away. */
const WARM_MS = 350

const states = new WeakMap<HTMLElement, TipState>()

let tip: HTMLDivElement | null = null
let current: HTMLElement | null = null
let showTimer: ReturnType<typeof setTimeout> | null = null
let warmUntil = 0

function ensure(): HTMLDivElement {
  if (tip) return tip
  tip = document.createElement('div')
  tip.className = 'tip'
  tip.setAttribute('role', 'tooltip')
  tip.id = 'shifteo-tip'
  document.body.appendChild(tip)
  const hideNow = () => hide(true)
  window.addEventListener('scroll', hideNow, true)
  window.addEventListener('pointerdown', hideNow, true)
  window.addEventListener('blur', hideNow)
  return tip
}

function render(value: TipValue): string {
  if (!value) return ''
  const v = typeof value === 'string' ? { text: value } : value
  const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
  const keys = v.keys?.length
    ? `<span class="tip__keys">${v.keys.map(k => `<kbd>${esc(k)}</kbd>`).join('')}</span>`
    : ''
  const hint = v.hint ? `<span class="tip__hint">${esc(v.hint)}</span>` : ''
  return `<span class="tip__row"><span class="tip__text">${esc(v.text)}</span>${keys}</span>${hint}`
}

function place(el: HTMLElement) {
  const t = ensure()
  const r = el.getBoundingClientRect()
  const tw = t.offsetWidth
  const th = t.offsetHeight
  const gap = 8
  const below = r.top - th - gap < 8
  const top = below ? r.bottom + gap : r.top - th - gap
  const center = r.left + r.width / 2
  const left = Math.max(8, Math.min(window.innerWidth - tw - 8, center - tw / 2))
  t.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
  t.style.setProperty('--arrow', `${Math.round(center - left)}px`)
  t.dataset.side = below ? 'below' : 'above'
}

function show(el: HTMLElement) {
  const state = states.get(el)
  if (!state?.value) return
  const t = ensure()
  current = el
  t.innerHTML = render(state.value)
  t.classList.remove('is-visible')
  place(el)
  el.setAttribute('aria-describedby', t.id)
  requestAnimationFrame(() => t.classList.add('is-visible'))
}

function hide(immediate = false) {
  if (showTimer) clearTimeout(showTimer)
  showTimer = null
  if (!tip || !current) return
  current.removeAttribute('aria-describedby')
  if (tip.classList.contains('is-visible')) warmUntil = Date.now() + WARM_MS
  tip.classList.remove('is-visible')
  if (immediate) warmUntil = 0
  current = null
}

function schedule(el: HTMLElement) {
  if (showTimer) clearTimeout(showTimer)
  if (Date.now() < warmUntil || current) {
    show(el)
    return
  }
  showTimer = setTimeout(() => show(el), SHOW_DELAY_MS)
}

export const vTip: Directive<HTMLElement, TipValue> = {
  mounted(el, binding) {
    const state: TipState = {
      value: binding.value,
      enter: () => schedule(el),
      leave: () => { if (current === el || showTimer) hide() },
      focus: () => { if (el.matches(':focus-visible')) show(el) }
    }
    states.set(el, state)
    el.addEventListener('pointerenter', state.enter)
    el.addEventListener('pointerleave', state.leave)
    el.addEventListener('focus', state.focus)
    el.addEventListener('blur', state.leave)
  },
  updated(el, binding) {
    const state = states.get(el)
    if (!state) return
    state.value = binding.value
    if (current === el) {
      if (!binding.value) hide(true)
      else {
        tip!.innerHTML = render(binding.value)
        place(el)
      }
    }
  },
  beforeUnmount(el) {
    const state = states.get(el)
    if (state) {
      el.removeEventListener('pointerenter', state.enter)
      el.removeEventListener('pointerleave', state.leave)
      el.removeEventListener('focus', state.focus)
      el.removeEventListener('blur', state.leave)
    }
    if (current === el) hide(true)
    states.delete(el)
  }
}
