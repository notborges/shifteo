import { describe, expect, it } from 'vitest'
import {
  DEFAULT_VIDEO_SETTINGS,
  RESOLUTIONS,
  fitToDevice,
  smallerResolution,
  estimateBytes,
  normalizeVideoSettings,
  outputSize,
  planExport,
  encodersAvailable,
  resolutionFor,
  retryBitrate,
  type Resolution,
  type Support,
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
  it('never enlarges and keeps both sides even', () => {
    expect(outputSize({ width: 640, height: 360 }, 1080)).toEqual({ width: 640, height: 360 })
    expect(outputSize({ width: 1001, height: 563 }, 'original')).toEqual({ width: 1002, height: 564 })
  })
})

describe('bitrateFor', () => {
  it('never asks more than the original had', () => {
    const thin = { ...info, videoBitrate: 2_000_000 }
    expect(planExport(thin, { ...DEFAULT_VIDEO_SETTINGS, quality: 95 }, whole).videoBitrate).toBeLessThanOrEqual(2_000_000)
    const hevc = { ...thin, codec: 'hevc' }
    expect(planExport(hevc, { ...DEFAULT_VIDEO_SETTINGS, quality: 95 }, whole).videoBitrate).toBeLessThanOrEqual(2_800_000)
  })

  it('makes HEVC into an MP4, and keeps HEVC as HEVC when re-encoding thin', () => {
    const plan = planExport(info, { ...DEFAULT_VIDEO_SETTINGS, format: 'hevc' }, whole)
    expect(plan.container).toBe('mp4')
    expect(plan.videoCodec).toBe('hevc')
    const hevc = { ...info, codec: 'hevc', videoBitrate: 2_000_000 }
    expect(planExport(hevc, { ...DEFAULT_VIDEO_SETTINGS, format: 'hevc', quality: 95 }, whole).videoBitrate).toBeLessThanOrEqual(2_000_000)
  })
})

describe('file size targets', () => {
  it('plans an estimate under the target', () => {
    const plan = planExport(info, { ...DEFAULT_VIDEO_SETTINGS, qualityMode: 'size', targetMB: 25 }, whole)
    expect(estimateBytes(plan)!).toBeLessThan(25e6)
    expect(plan.audio).toBe('copy')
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
})

const everything: Support = {
  video: { mp4: [...RESOLUTIONS], hevc: [...RESOLUTIONS], webm: [...RESOLUTIONS], gif: [...RESOLUTIONS], webp: [...RESOLUTIONS], m4a: [...RESOLUTIONS] },
  audio: { aac: true, opus: true }
}

describe('what the device can make', () => {
  it('moves to a format the device makes, and down to a size its encoder takes', () => {
    const noH264 = { ...everything, video: { ...everything.video, mp4: [] } }
    expect(fitToDevice(DEFAULT_VIDEO_SETTINGS, noH264)).toEqual({ format: 'hevc' })
    const small = { ...everything, video: { ...everything.video, mp4: [1080, 720, 480] as Resolution[] } }
    expect(fitToDevice(DEFAULT_VIDEO_SETTINGS, small)).toEqual({ resolution: 1080 })
  })

  it('puts Opus in an MP4 when there’s no AAC encoder, and says when sound is left out', () => {
    const opus = { ...info, audio: { ...info.audio!, codec: 'opus' } }
    const noAac = { ...everything, audio: { aac: false, opus: true } }
    const plan = planExport(opus, DEFAULT_VIDEO_SETTINGS, whole, noAac)
    expect([plan.audio, plan.audioCodec, plan.audioReason]).toEqual(['encode', 'opus', 'opus-in-mp4'])
    const none = { ...everything, audio: { aac: false, opus: false } }
    expect(planExport(opus, DEFAULT_VIDEO_SETTINGS, whole, none).audioReason).toBe('cant-encode')
    // Sound the container takes as it is needs no encoder.
    expect(planExport(info, DEFAULT_VIDEO_SETTINGS, whole, none).audio).toBe('copy')
  })

  it('offers the next smaller size after the encoder gives up', () => {
    const uhd = { ...info, width: 3840, height: 2160 }
    const plan = planExport(uhd, DEFAULT_VIDEO_SETTINGS, whole)
    expect(smallerResolution(uhd, plan, [...RESOLUTIONS])).toBe(1080)
    expect(smallerResolution(uhd, plan, ['original'])).toBeNull()
  })
})

describe('names and times', () => {
  it('ignores saved settings it doesn’t know', () => {
    expect(normalizeVideoSettings({ format: 'avi', quality: 400, resolution: 720, animResolution: 1080, frameRate: 60 })).toEqual({ ...DEFAULT_VIDEO_SETTINGS, resolution: 720 })
  })
})

describe('resolutionFor', () => {
  const settings = { ...DEFAULT_VIDEO_SETTINGS, format: 'mp4' as const, resolution: 'original' as Resolution }
  const support = (sizes: Resolution[]): Support => ({ video: { mp4: sizes, hevc: [], webm: [], gif: [], webp: [], m4a: [] }, audio: { aac: true, opus: true } })

  it('stays under the size the encoder gave up above, for this clip only', () => {
    expect(resolutionFor(info, settings, support(['original', 1080, 720, 480]), 720)).toBe(720)
  })
})

describe('animations', () => {
  const gif = { ...DEFAULT_VIDEO_SETTINGS, format: 'gif' as const }

  it('keeps the animation size when the device has no video encoders', () => {
    const none: Support = { video: { mp4: [], hevc: [], webm: [], gif: ['original', 480, 360, 240], webp: ['original', 480, 360, 240], m4a: ['original'] }, audio: { aac: false, opus: false } }
    expect(encodersAvailable(none)).toEqual([])
    expect(fitToDevice(gif, none)).toBeNull()
  })
})

describe('sound only', () => {
  const m4a = { ...DEFAULT_VIDEO_SETTINGS, format: 'm4a' as const }

  it('leaves the video’s resolution alone', () => {
    expect(fitToDevice({ ...m4a, resolution: 720 }, { ...everything, video: { ...everything.video, m4a: ['original'] } })).toBeNull()
  })
})
