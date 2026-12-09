import { describe, expect, it } from 'vitest'
import {
  DEFAULT_VIDEO_SETTINGS,
  bitrateFor,
  bitrateForSize,
  estimateBytes,
  formatTime,
  isVideoFile,
  normalizeVideoSettings,
  outputSize,
  planExport,
  retryBitrate,
  targetRoomy,
  targetTooSmall,
  videoFilename,
  type VideoInfo
} from './plan'

const info: VideoInfo = {
  duration: 60,
  width: 1920,
  height: 1080,
  codec: 'avc',
  canDecode: true,
  fps: 30,
  hdr: false,
  videoBitrate: 12_000_000,
  audio: { codec: 'aac', channels: 2, sampleRate: 48000, bitrate: 160_000, canDecode: true },
  container: 'MP4'
}
const whole = { start: 0, end: 60 }

describe('outputSize', () => {
  it('scales by the short side, so tall phone videos keep their width right', () => {
    expect(outputSize({ width: 1920, height: 1080 }, 720)).toEqual({ width: 1280, height: 720 })
    expect(outputSize({ width: 1080, height: 1920 }, 720)).toEqual({ width: 720, height: 1280 })
  })

  it('never enlarges and keeps both sides even', () => {
    expect(outputSize({ width: 640, height: 360 }, 1080)).toEqual({ width: 640, height: 360 })
    expect(outputSize({ width: 1001, height: 563 }, 'original')).toEqual({ width: 1002, height: 564 })
  })
})

describe('bitrateFor', () => {
  it('rises with quality and with the picture size', () => {
    expect(bitrateFor(80, 1920, 1080, 30, 'mp4')).toBeGreaterThan(bitrateFor(40, 1920, 1080, 30, 'mp4'))
    expect(bitrateFor(60, 1920, 1080, 30, 'mp4')).toBeGreaterThan(bitrateFor(60, 1280, 720, 30, 'mp4'))
  })

  it('lands near usual rates for 1080p at the default quality', () => {
    const rate = bitrateFor(60, 1920, 1080, 30, 'mp4')
    expect(rate).toBeGreaterThan(4_000_000)
    expect(rate).toBeLessThan(9_000_000)
  })

  it('never asks more than the original had', () => {
    const thin = { ...info, videoBitrate: 2_000_000 }
    expect(planExport(thin, { ...DEFAULT_VIDEO_SETTINGS, quality: 95 }, whole).videoBitrate).toBeLessThanOrEqual(2_000_000)
    const hevc = { ...thin, codec: 'hevc' }
    expect(planExport(hevc, { ...DEFAULT_VIDEO_SETTINGS, quality: 95 }, whole).videoBitrate).toBeLessThanOrEqual(2_800_000)
  })

  it('asks less of VP9', () => {
    expect(bitrateFor(60, 1920, 1080, 30, 'webm')).toBeLessThan(bitrateFor(60, 1920, 1080, 30, 'mp4'))
  })
})

describe('file size targets', () => {
  it('leaves room for the sound and the container', () => {
    const rate = bitrateForSize(25e6, 60, 128_000)
    const bytes = ((rate + 128_000) * 60) / 8
    expect(bytes).toBeLessThan(25e6)
    expect(bytes).toBeGreaterThan(22e6)
  })

  it('plans an estimate under the target', () => {
    const plan = planExport(info, { ...DEFAULT_VIDEO_SETTINGS, qualityMode: 'size', targetMB: 25 }, whole)
    expect(estimateBytes(plan)!).toBeLessThan(25e6)
    expect(plan.audio).toBe('copy')
  })

  it('says when a target is too small to look like anything', () => {
    expect(targetTooSmall(info, { ...DEFAULT_VIDEO_SETTINGS, qualityMode: 'size', targetMB: 1 }, whole)).toBe(true)
    expect(targetTooSmall(info, { ...DEFAULT_VIDEO_SETTINGS, qualityMode: 'size', targetMB: 50 }, whole)).toBe(false)
  })

  it('never spends more than the original on a roomy target', () => {
    const plan = planExport(info, { ...DEFAULT_VIDEO_SETTINGS, qualityMode: 'size', targetMB: 500 }, whole)
    expect(plan.videoBitrate).toBeLessThanOrEqual(info.videoBitrate!)
    expect(targetRoomy(info, { ...DEFAULT_VIDEO_SETTINGS, qualityMode: 'size', targetMB: 500 }, whole)).toBe(true)
  })

  it('takes off more than the overshoot on a second try', () => {
    const plan = planExport(info, { ...DEFAULT_VIDEO_SETTINGS, qualityMode: 'size', targetMB: 25 }, whole)
    expect(retryBitrate(plan, 30e6, 25e6)).toBeLessThan(plan.videoBitrate * (25 / 30))
  })
})

describe('planExport', () => {
  it('copies the picture only when the container takes its codec', () => {
    const settings = { ...DEFAULT_VIDEO_SETTINGS, qualityMode: 'copy' as const }
    expect(planExport(info, settings, whole).copy).toBe(true)
    expect(planExport(info, { ...settings, format: 'webm' }, whole).copy).toBe(false)
  })

  it('drops the sound when asked, and re-encodes sound the container can’t take', () => {
    expect(planExport(info, { ...DEFAULT_VIDEO_SETTINGS, sound: false }, whole).audio).toBe('drop')
    const opus = { ...info, audio: { ...info.audio!, codec: 'opus' } }
    expect(planExport(opus, DEFAULT_VIDEO_SETTINGS, whole).audio).toBe('encode')
    expect(planExport(opus, { ...DEFAULT_VIDEO_SETTINGS, format: 'webm' }, whole).audio).toBe('copy')
  })

  it('counts only the trimmed part', () => {
    const full = estimateBytes(planExport(info, DEFAULT_VIDEO_SETTINGS, whole))!
    const half = estimateBytes(planExport(info, DEFAULT_VIDEO_SETTINGS, { start: 10, end: 40 }))!
    expect(half / full).toBeCloseTo(0.5, 1)
  })
})

describe('names and times', () => {
  it('renames to the new container', () => {
    expect(videoFilename('IMG_0042.MOV', 'mp4')).toBe('IMG_0042.mp4')
    expect(videoFilename('clip.final.webm', 'mp4')).toBe('clip.final.mp4')
  })

  it('knows a video by type or by name', () => {
    expect(isVideoFile(new File([''], 'a.mov', { type: '' }))).toBe(true)
    expect(isVideoFile(new File([''], 'a', { type: 'video/mp4' }))).toBe(true)
    expect(isVideoFile(new File([''], 'a.png', { type: 'image/png' }))).toBe(false)
  })

  it('formats times', () => {
    expect(formatTime(83.4)).toBe('1:23')
    expect(formatTime(3725)).toBe('1:02:05')
    expect(formatTime(5.46, true)).toBe('0:05.4')
  })

  it('ignores saved settings it doesn’t know', () => {
    expect(normalizeVideoSettings({ format: 'gif', quality: 400, resolution: 720 })).toEqual({ ...DEFAULT_VIDEO_SETTINGS, resolution: 720 })
  })
})
