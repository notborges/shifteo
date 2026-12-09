import { formatNumber, t } from '@/i18n'
import type { VideoFormat, VideoInfo } from './plan'

/* Names people know for what's inside a video file. */

const CONTAINERS: Record<string, string> = {
  'QuickTime File Format': 'MOV',
  MP4: 'MP4',
  WebM: 'WebM',
  Matroska: 'MKV'
}

export function containerLabel(info: Pick<VideoInfo, 'container'>): string {
  return CONTAINERS[info.container] ?? info.container
}

const FORMAT_NAMES: Record<VideoFormat, string> = { mp4: 'MP4', hevc: 'HEVC', webm: 'WebM', gif: 'GIF', webp: 'WebP', m4a: 'M4A' }

export function formatLabel(format: VideoFormat): string {
  return FORMAT_NAMES[format]
}

const CODECS: Record<string, string> = {
  avc: 'H.264',
  gif: 'GIF',
  hevc: 'HEVC',
  vp8: 'VP8',
  vp9: 'VP9',
  av1: 'AV1',
  prores: 'ProRes',
  aac: 'AAC',
  opus: 'Opus',
  mp3: 'MP3',
  vorbis: 'Vorbis',
  flac: 'FLAC',
  ac3: 'AC-3',
  eac3: 'E-AC-3'
}

export function codecLabel(codec: string | null | undefined): string {
  if (!codec) return '?'
  if (codec.startsWith('pcm')) return 'PCM'
  return CODECS[codec] ?? codec.toUpperCase()
}

/** 6_480_000 → "6.5 Mbps", 640_000 → "640 kbps". */
export function formatRate(bitsPerSecond: number): string {
  if (bitsPerSecond >= 1e6) return `${formatNumber(bitsPerSecond / 1e6, bitsPerSecond < 1e7 ? 1 : 0)} Mbps`
  return `${formatNumber(Math.round(bitsPerSecond / 1000))} kbps`
}

export function describeVideoQuality(q: number): string {
  if (q >= 90) return t('video.quality.says90')
  if (q >= 70) return t('video.quality.says70')
  if (q >= 50) return t('video.quality.says50')
  if (q >= 30) return t('video.quality.says30')
  return t('video.quality.saysLow')
}
