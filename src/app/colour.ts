/** Colour helpers shared by the tone edits, the effects and the encoder. */

export type RGB = [number, number, number]

/** Relative luminance weights (Rec. 709), on whatever scale the channels are. */
export const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

/** '#rrggbb' to its three channels, 0–255. */
export function hex(c: string): RGB {
  return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]
}

/** sRGB to linear light, by table. */
export const LIN = new Float32Array(256)
for (let i = 0; i < 256; i++) {
  const c = i / 255
  LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
/** Linear light back to sRGB 0–255, by a 4096-step table. */
const SRGB = new Uint8ClampedArray(4096)
for (let i = 0; i < 4096; i++) {
  const c = i / 4095
  SRGB[i] = Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055))
}
export const toSrgb = (v: number) => SRGB[Math.round(clamp01(v) * 4095)]!

export type Lab = [number, number, number]

export function toOklab([r, g, b]: RGB): Lab {
  const lr = LIN[Math.round(r)]!
  const lg = LIN[Math.round(g)]!
  const lb = LIN[Math.round(b)]!
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ]
}

export function fromOklab([L, a, b]: Lab): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  ]
}
