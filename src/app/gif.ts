/*
 * A GIF that moves opens on the video page; one that doesn't is a picture, and joins the images.
 * Telling them apart reads only the GIF's block layout, not its pixels.
 */

export async function isAnimatedGif(file: File): Promise<boolean> {
  try {
    const { GifReader } = await import('omggif')
    return new GifReader(new Uint8Array(await file.arrayBuffer())).numFrames() > 1
  } catch {
    // Not a GIF it can read: the image page says so if it can't open it either.
    return false
  }
}
