/*
 * Phones and tablets save through the share sheet, where "Save Image" puts a picture in Photos
 * and the other choices send it on. Computers keep downloading files.
 */

const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

/** Whether this device should offer the share sheet for images at all. */
export const sharesFiles = touch
  && typeof navigator.canShare === 'function'
  && navigator.canShare({ files: [new File([''], 'image.jpg', { type: 'image/jpeg' })] })

/** Whether these particular files can go through the share sheet. Some browsers refuse some types. */
export function canShare(files: File[]): boolean {
  if (!sharesFiles || !files.length) return false
  try {
    return navigator.canShare({ files })
  } catch {
    return false
  }
}

/**
 * Open the share sheet. Call it straight from the tap, with the files already made:
 * Safari refuses to share once the tap is a moment old.
 */
export async function shareFiles(files: File[]): Promise<'shared' | 'cancelled' | 'failed'> {
  try {
    await navigator.share({ files })
    return 'shared'
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    console.error('[Shifteo] Could not share', error)
    return 'failed'
  }
}
