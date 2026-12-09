import { describe, expect, it } from 'vitest'
import {
  DEFAULT_VIDEO_SETTINGS,
  RESOLUTIONS,
  bitrateFor,
  bitrateForSize,
  fitToDevice,
  formatsAvailable,
  smallerResolution,
  estimateBytes,
  formatTime,
  isVideoFile,
  normalizeVideoSettings,
  outputSize,
  planExport,
  soundBitrate,
  animationFrames,
  encodersAvailable,
  resolutionFor,
  retryBitrate,
  targetRoomy,
  targetTooSmall,
  videoFilename,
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
    expect(bitrateFor(80, 1920, 1080, 30, 'avc')).toBeGreaterThan(bitrateFor(40, 1920, 1080, 30, 'avc'))
    expect(bitrateFor(60, 1920, 1080, 30, 'avc')).toBeGreaterThan(bitrateFor(60, 1280, 720, 30, 'avc'))
  })

  it('lands near usual rates for 1080p at the default quality', () => {
    const rate = bitrateFor(60, 1920, 1080, 30, 'avc')
    expect(rate).toBeGreaterThan(4_000_000)
    expect(rate).toBeLessThan(9_000_000)
  })

  it('never asks more than the original had', () => {
    const thin = { ...info, videoBitrate: 2_000_000 }
    expect(planExport(thin, { ...DEFAULT_VIDEO_SETTINGS, quality: 95 }, whole).videoBitrate).toBeLessThanOrEqual(2_000_000)
    const hevc = { ...thin, codec: 'hevc' }
    expect(planExport(hevc, { ...DEFAULT_VIDEO_SETTINGS, quality: 95 }, whole).videoBitrate).toBeLessThanOrEqual(2_800_000)
  })

  it('asks less of VP9 and HEVC', () => {
    expect(bitrateFor(60, 1920, 1080, 30, 'vp9')).toBeLessThan(bitrateFor(60, 1920, 1080, 30, 'avc'))
    expect(bitrateFor(60, 1920, 1080, 30, 'hevc')).toBeLessThan(bitrateFor(60, 1920, 1080, 30, 'avc'))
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

const everything: Support = {
  video: { mp4: [...RESOLUTIONS], hevc: [...RESOLUTIONS], webm: [...RESOLUTIONS], gif: [...RESOLUTIONS], webp: [...RESOLUTIONS], m4a: [...RESOLUTIONS] },
  audio: { aac: true, opus: true }
}

describe('what the device can make', () => {
  it('leaves settings alone when the device makes them', () => {
    expect(fitToDevice(DEFAULT_VIDEO_SETTINGS, everything)).toBeNull()
  })

  it('moves to a format the device makes, and down to a size its encoder takes', () => {
    const noH264 = { ...everything, video: { ...everything.video, mp4: [] } }
    expect(fitToDevice(DEFAULT_VIDEO_SETTINGS, noH264)).toEqual({ format: 'hevc' })
    const small = { ...everything, video: { ...everything.video, mp4: [1080, 720, 480] as Resolution[] } }
    expect(fitToDevice(DEFAULT_VIDEO_SETTINGS, small)).toEqual({ resolution: 1080 })
  })

  it('hides HEVC until the device is known to make it', () => {
    expect(formatsAvailable(null)).toEqual(['mp4', 'webm', 'gif', 'webp', 'm4a'])
    expect(formatsAvailable({ video: { ...everything.video, hevc: [] } })).toEqual(['mp4', 'webm', 'gif', 'webp', 'm4a'])
    expect(formatsAvailable(everything)).toEqual(['mp4', 'hevc', 'webm', 'gif', 'webp', 'm4a'])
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
    expect(normalizeVideoSettings({ format: 'avi', quality: 400, resolution: 720, animResolution: 1080, frameRate: 60 })).toEqual({ ...DEFAULT_VIDEO_SETTINGS, resolution: 720 })
  })
})

describe('resolutionFor', () => {
  const settings = { ...DEFAULT_VIDEO_SETTINGS, format: 'mp4' as const, resolution: 'original' as Resolution }
  const support = (sizes: Resolution[]): Support => ({ video: { mp4: sizes, hevc: [], webm: [], gif: [], webp: [], m4a: [] }, audio: { aac: true, opus: true } })

  it('keeps what was asked when the device makes it', () => {
    expect(resolutionFor(info, settings, support(['original', 1080, 720, 480]), null)).toBe('original')
  })

  it('steps down to the largest size the device makes', () => {
    expect(resolutionFor(info, settings, support([720, 480]), null)).toBe(720)
  })

  it('stays under the size the encoder gave up above, for this clip only', () => {
    expect(resolutionFor(info, settings, support(['original', 1080, 720, 480]), 720)).toBe(720)
  })

  it('ignores a cap that is bigger than what was asked', () => {
    expect(resolutionFor(info, { ...settings, resolution: 480 }, support(['original', 1080, 720, 480]), 720)).toBe(480)
  })
})

describe('animations', () => {
  const gif = { ...DEFAULT_VIDEO_SETTINGS, format: 'gif' as const }

  it('makes a GIF at its own size, with no sound, at the chosen frame rate', () => {
    const plan = planExport(info, gif, { start: 0, end: 4 })
    expect([plan.container, plan.width, plan.height]).toEqual(['gif', 640, 360])
    expect(plan.audio).toBe('drop')
    expect(plan.frameRate).toBe(15)
    expect(animationFrames(plan)).toBe(60)
  })

  it('never has more frames a second than the original', () => {
    expect(planExport({ ...info, fps: 12 }, { ...gif, frameRate: 24 }, whole).frameRate).toBe(12)
  })

  it('is made at a quality even when a file size or copying is chosen', () => {
    const plan = planExport(info, { ...gif, qualityMode: 'copy' }, whole)
    expect(plan.copy).toBe(false)
    expect(plan.frameRate).toBe(15)
  })

  it('keeps the video’s resolution apart from the animation’s', () => {
    const plan = planExport(info, { ...gif, resolution: 1080, animResolution: 240 }, whole)
    expect(plan.height).toBe(240)
  })

  it('guesses a size, and takes a measured one when it has it', () => {
    const plan = planExport(info, gif, { start: 0, end: 2 })
    expect(estimateBytes(plan)).toBeGreaterThan(0)
    expect(estimateBytes(plan, 0.1)).toBe(Math.round(640 * 360 * 30 * 0.1))
  })

  it('is offered on a device that can only copy video', () => {
    const none: Support = { video: { mp4: [], hevc: [], webm: [], gif: ['original', 480, 360, 240], webp: ['original', 480, 360, 240], m4a: ['original'] }, audio: { aac: false, opus: false } }
    expect(encodersAvailable(none)).toEqual([])
    expect(fitToDevice(gif, none)).toBeNull()
  })
})

describe('sound only', () => {
  const m4a = { ...DEFAULT_VIDEO_SETTINGS, format: 'm4a' as const }
  const aacSupport: Support = { ...everything, audio: { aac: true, opus: true } }

  it('copies AAC as it is when Original is chosen', () => {
    const plan = planExport(info, { ...m4a, qualityMode: 'copy' }, whole, aacSupport)
    expect([plan.container, plan.audio, plan.copy]).toEqual(['m4a', 'copy', true])
    expect(estimateBytes(plan)).toBeGreaterThan(0)
  })

  it('makes AAC at the quality’s bitrate otherwise', () => {
    const plan = planExport(info, m4a, whole, aacSupport)
    expect([plan.audio, plan.audioCodec, plan.audioBitrate]).toEqual(['encode', 'aac', soundBitrate(60)])
    expect(estimateBytes(plan)! / ((soundBitrate(60) * 60) / 8)).toBeCloseTo(1, 1)
  })

  it('makes Opus where the browser has no AAC encoder, and says so', () => {
    const plan = planExport({ ...info, audio: { ...info.audio!, codec: 'opus' } }, m4a, whole, { ...everything, audio: { aac: false, opus: true } })
    expect([plan.audioCodec, plan.audioReason]).toEqual(['opus', 'opus-in-mp4'])
  })

  it('has nothing to make from a video with no sound', () => {
    expect(planExport({ ...info, audio: null }, m4a, whole).audio).toBe('drop')
  })

  it('goes from 32 to 256 kbps', () => {
    expect([soundBitrate(1), soundBitrate(60), soundBitrate(100)]).toEqual([32_000, 112_000, 256_000])
  })

  it('leaves the video’s resolution alone', () => {
    expect(fitToDevice({ ...m4a, resolution: 720 }, { ...everything, video: { ...everything.video, m4a: ['original'] } })).toBeNull()
  })
})
