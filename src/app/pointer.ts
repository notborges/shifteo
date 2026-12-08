/** Follow one pointer on `el` until it is lifted or cancelled. */
export function dragWith(el: HTMLElement, pointerId: number, move: (e: PointerEvent) => void, done?: () => void) {
  el.setPointerCapture(pointerId)
  const up = () => {
    done?.()
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', up)
  }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
}
