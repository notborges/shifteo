import type { RotationAngle } from '@/workers/types'
import type { ImageEdits, WorkItem } from './types'

/** Edits after turning the image a quarter, keeping the crop on the same part of the picture. */
export function rotated(edits: ImageEdits, delta: 90 | -90): Partial<ImageEdits> {
  const { rotation, crop, flipH, flipV } = edits
  // Flips are applied after rotation, so with one flip on, the stored turn runs the other way.
  const stored = flipH !== flipV ? -delta : delta
  const next = ((((rotation + stored) % 360) + 360) % 360) as RotationAngle
  const turned = crop && (delta === 90
    ? { x: 1 - crop.y - crop.height, y: crop.x, width: crop.height, height: crop.width }
    : { x: crop.y, y: 1 - crop.x - crop.width, width: crop.height, height: crop.width })
  return { rotation: next, crop: turned }
}

/** Edits after mirroring the image, with the crop mirrored too. */
export function flipped(edits: ImageEdits, axis: 'h' | 'v'): Partial<ImageEdits> {
  const { flipH, flipV, crop } = edits
  const mirrored = crop && (axis === 'h'
    ? { ...crop, x: 1 - crop.x - crop.width }
    : { ...crop, y: 1 - crop.y - crop.height })
  return axis === 'h' ? { flipH: !flipH, crop: mirrored } : { flipV: !flipV, crop: mirrored }
}

export function sourceLabel(item: Pick<WorkItem, 'sourceFormat'>, labels: Record<string, string>): string {
  const f = item.sourceFormat
  return f ? labels[f] ?? f.toUpperCase() : 'Image'
}
