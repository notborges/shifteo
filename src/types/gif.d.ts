declare module 'omggif' {
  export interface GifFrameInfo {
    x: number
    y: number
    width: number
    height: number
    has_local_palette: boolean
    palette_offset: number | null
    palette_size: number | null
    data_offset: number
    data_length: number
    transparent_index: number | null
    interlaced: boolean
    /** Hundredths of a second */
    delay: number
    /** 0 none, 1 keep, 2 clear to background, 3 restore the previous */
    disposal: number
  }

  export class GifReader {
    constructor(buf: Uint8Array)
    width: number
    height: number
    numFrames(): number
    loopCount(): number | null
    frameInfo(frame: number): GifFrameInfo
    decodeAndBlitFrameRGBA(frame: number, pixels: Uint8Array | Uint8ClampedArray): void
  }
}

declare module 'gifenc' {
  export type Palette = number[][]
  export type PixelFormat = 'rgb565' | 'rgb444' | 'rgba4444'

  export interface GIFEncoderStream {
    writeFrame(
      index: Uint8Array,
      width: number,
      height: number,
      options?: {
        palette?: Palette
        /** Milliseconds; written in hundredths of a second */
        delay?: number
        /** -1 once, 0 forever, more for that many times */
        repeat?: number
        transparent?: boolean
        transparentIndex?: number
        colorDepth?: number
        dispose?: number
        first?: boolean
      }
    ): void
    finish(): void
    bytes(): Uint8Array<ArrayBuffer>
    bytesView(): Uint8Array
    reset(): void
  }

  export function GIFEncoder(options?: { auto?: boolean; initialCapacity?: number }): GIFEncoderStream
  export function quantize(
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    options?: { format?: PixelFormat; oneBitAlpha?: boolean | number; clearAlpha?: boolean }
  ): Palette
  export function applyPalette(rgba: Uint8Array | Uint8ClampedArray, palette: Palette, format?: PixelFormat): Uint8Array
}
