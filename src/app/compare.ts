import type { CropFraction, ImageEdits } from './types'

interface Size {
  width: number
  height: number
}

/**
 * Where the result sits over the original in the comparison, as fractions of the original:
 * the part that was kept. A stretched result keeps its own shape, centred in that part, so
 * the squeeze shows. A mirrored result sits over the mirrored place; a turned one, which has
 * the other shape, is centred in the frame.
 *
 * `kept` is the kept part of the turned picture, `turned` the turned picture's size, `frame`
 * the size of what is on screen (the untouched original), and `stretchTo` the output size
 * when the result is stretched to it.
 */
export function resultRegion(
  edits: Pick<ImageEdits, 'rotation' | 'flipH' | 'flipV'>,
  kept: CropFraction,
  turned: Size,
  frame: Size,
  stretchTo: Size | null
): CropFraction {
  let r = kept
  if (stretchTo) {
    const rw = kept.width * turned.width
    const rh = kept.height * turned.height
    const aspect = stretchTo.width / stretchTo.height
    const w = aspect > rw / rh ? rw : rh * aspect
    const h = aspect > rw / rh ? rw / aspect : rh
    r = { x: kept.x + (rw - w) / 2 / turned.width, y: kept.y + (rh - h) / 2 / turned.height, width: w / turned.width, height: h / turned.height }
  }
  const turn = edits.rotation
  if (turn === 90 || turn === 270) {
    const s = Math.min(frame.width / turned.width, frame.height / turned.height)
    const vw = (turned.width * s) / frame.width
    const vh = (turned.height * s) / frame.height
    const vx = (1 - vw) / 2
    const vy = (1 - vh) / 2
    return { x: vx + r.x * vw, y: vy + r.y * vh, width: r.width * vw, height: r.height * vh }
  }
  // Half a turn is a mirror both ways.
  const mirrorX = edits.flipH !== (turn === 180)
  const mirrorY = edits.flipV !== (turn === 180)
  return {
    x: mirrorX ? 1 - r.x - r.width : r.x,
    y: mirrorY ? 1 - r.y - r.height : r.y,
    width: r.width,
    height: r.height
  }
}

/** True when the region is the whole picture, give or take rounding. */
export function isWhole(r: CropFraction): boolean {
  return r.x <= 0.0005 && r.y <= 0.0005 && r.width >= 0.9995 && r.height >= 0.9995
}
