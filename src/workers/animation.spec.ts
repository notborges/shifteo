import { describe, expect, it } from 'vitest'
import { GIFEncoder } from 'gifenc'
import { frameChunks, frameDurations, gifDelayMs, isGifBytes, muxWebp, readGif } from './animation'

/** A tiny GIF: a red frame, then a green square drawn over part of it, then cleared. */
function tinyGif(): Uint8Array {
  const gif = GIFEncoder()
  const palette = [[255, 0, 0], [0, 255, 0], [0, 0, 255]]
  gif.writeFrame(new Uint8Array(16).fill(0), 4, 4, { palette, delay: 100 })
  gif.writeFrame(new Uint8Array(4).fill(1), 2, 2, { palette, delay: 0, dispose: 2 })
  gif.writeFrame(new Uint8Array(16).fill(2), 4, 4, { palette, delay: 250 })
  gif.finish()
  return gif.bytes()
}

describe('reading a GIF', () => {
  it('knows a GIF by its first bytes', () => {
    expect(isGifBytes(tinyGif())).toBe(true)
    expect(isGifBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0]))).toBe(false)
  })

  it('reads the size, the frames and how long each is shown', () => {
    const gif = readGif(tinyGif())
    expect([gif.width, gif.height, gif.count]).toEqual([4, 4, 3])
    // 0 ms is shown for 100 ms, as browsers do.
    expect(gif.delays).toEqual([100, 100, 250])
  })

  it('draws each frame over the ones before it', () => {
    const frames = [...readGif(tinyGif()).frames()].length
    expect(frames).toBe(3)
    const gif = readGif(tinyGif())
    const it = gif.frames()
    it.next()
    const second = it.next().value!
    // The green patch covers the top left; the red frame shows around it.
    expect([...second.slice(0, 4)]).toEqual([0, 255, 0, 255])
    expect([...second.slice(3 * 4, 3 * 4 + 4)]).toEqual([255, 0, 0, 255])
  })

  it('treats 0 and 10 ms as 100 ms', () => {
    expect([gifDelayMs(0), gifDelayMs(1), gifDelayMs(2), gifDelayMs(7)]).toEqual([100, 100, 20, 70])
  })
})

describe('frameDurations', () => {
  it('adds up to the length, with no drift', () => {
    const d = frameDurations(2, 15, 10)
    expect(d).toHaveLength(30)
    expect(d.reduce((a, b) => a + b, 0)).toBe(2000)
    expect(new Set(d)).toEqual(new Set([60, 70]))
  })

  it('never shows a frame for less than 20 ms', () => {
    expect(Math.min(...frameDurations(1, 24, 10))).toBeGreaterThanOrEqual(20)
  })

  it('makes one frame of a very short clip', () => {
    expect(frameDurations(0.01, 10, 1)).toEqual([20])
  })
})

describe('animated WebP', () => {
  /** A still WebP's container around a fake VP8 chunk of `n` bytes */
  function still(n: number): Uint8Array {
    const payload = new Uint8Array(n).fill(7)
    const out = new Uint8Array(12 + 8 + n + (n & 1))
    out.set([0x52, 0x49, 0x46, 0x46], 0)
    new DataView(out.buffer).setUint32(4, out.length - 8, true)
    out.set([0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20], 8)
    new DataView(out.buffer).setUint32(16, n, true)
    out.set(payload, 20)
    return out
  }

  it('keeps the picture chunk of a still, padded to an even length', () => {
    expect(frameChunks(still(5))).toHaveLength(8 + 5 + 1)
  })

  it('writes RIFF, VP8X marked animated, ANIM and a frame chunk per frame', () => {
    const parts = muxWebp([{ chunks: frameChunks(still(4)), duration: 100 }, { chunks: frameChunks(still(6)), duration: 50 }], 640, 360)
    const bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
    let at = 0
    for (const p of parts) {
      bytes.set(p, at)
      at += p.length
    }
    const view = new DataView(bytes.buffer)
    const tag = (i: number) => String.fromCharCode(...bytes.slice(i, i + 4))
    expect(tag(0)).toBe('RIFF')
    expect(view.getUint32(4, true)).toBe(bytes.length - 8)
    expect(tag(8)).toBe('WEBP')
    expect(tag(12)).toBe('VP8X')
    expect(bytes[20]! & 0x02).toBe(0x02)
    // Canvas size, less one, in three bytes each.
    expect(bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16)).toBe(639)
    expect(bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16)).toBe(359)
    expect(tag(30)).toBe('ANIM')
    expect(tag(44)).toBe('ANMF')
    // The first frame's duration, after its position and size.
    expect(bytes[52 + 12]! | (bytes[52 + 13]! << 8)).toBe(100)
    // Each frame replaces the one before instead of being blended over it.
    expect(bytes[52 + 15]).toBe(0x02)
  })
})
