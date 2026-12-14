interface SaveFileHandle {
  createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void> }>
}

interface BrowserWindow extends Window {
  showSaveFilePicker?: (options: {
    suggestedName: string
    types: Array<{ description: string; accept: Record<string, string[]> }>
  }) => Promise<SaveFileHandle>
  webkitURL?: typeof URL
}

export async function downloadFile(blob: Blob, filename: string): Promise<void> {
  const browserWindow = window as BrowserWindow

  if (browserWindow.showSaveFilePicker) {
    try {
      const handle = await browserWindow.showSaveFilePicker({
        suggestedName: filename,
        types: [{
          description: 'File',
          accept: { [blob.type]: [`.${filename.split('.').pop()}`] },
        }],
      })

      const writable = await handle.createWritable()
      await writable.write(blob)
      await writable.close()
      return
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) {
        console.warn('File System Access API failed, falling back to download:', error)
      }
    }
  }

  const navigatorAny = window.navigator as typeof window.navigator & {
    msSaveOrOpenBlob?: (blob: Blob, defaultName?: string) => void
  }

  if (typeof navigatorAny.msSaveOrOpenBlob === 'function') {
    navigatorAny.msSaveOrOpenBlob(blob, filename)
    return
  }

  const anchor = document.createElementNS('http://www.w3.org/1999/xhtml', 'a') as HTMLAnchorElement
  const supportsDownloadAttr = typeof anchor.download !== 'undefined'
  const isMacOSWebView = typeof navigator !== 'undefined'
    && /Macintosh/.test(navigator.userAgent)
    && /AppleWebKit/.test(navigator.userAgent)
    && !/Safari/.test(navigator.userAgent)

  const URLObject = window.URL || browserWindow.webkitURL

  if (supportsDownloadAttr && !isMacOSWebView && URLObject?.createObjectURL) {
    const objectUrl = URLObject.createObjectURL(blob)
    anchor.href = objectUrl
    anchor.download = filename
    anchor.rel = 'noopener'
    const clickAnchor = () => {
      try {
        anchor.dispatchEvent(new MouseEvent('click'))
      } catch {
        const evt = document.createEvent('MouseEvents')
        evt.initMouseEvent('click', true, true, window, 0, 0, 0, 0, 0,
          false, false, false, false, 0, null)
        anchor.dispatchEvent(evt)
      }
    }
    setTimeout(clickAnchor, 0)
    setTimeout(() => {
      URLObject.revokeObjectURL(objectUrl)
    }, 40_000)
    return
  }

  await new Promise<void>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob'))
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      if (!result) {
        reject(new Error('Failed to generate download URL'))
        return
      }
      const url = result.replace(/^data:[^;]*/, 'data:attachment/file')
      const popup = window.open(url, '_blank')
      if (!popup) {
        window.location.href = url
      }
      resolve()
    }
    reader.readAsDataURL(blob)
  })
}

let lastZip: string | null = null

/**
 * Pack files into one ZIP and save it, reporting how far along it is (0 to 1). The files are stored
 * as they are: images and videos are already compressed, so squeezing them again only costs time.
 * The ZIP is streamed into the browser's private storage, so a batch of big files never has to fit
 * in memory; where there's none it's built in memory.
 */
export async function downloadAsZip(files: File[], zipFilename: string, onProgress?: (p: number) => void): Promise<void> {
  const { downloadZip, predictLength } = await import('client-zip')
  const entries = files.map(file => ({ name: file.name, input: file, lastModified: new Date() }))
  const total = Number(predictLength(files.map(f => ({ name: f.name, size: f.size })))) || 1
  let written = 0
  const counted = downloadZip(entries).body!.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      written += chunk.byteLength
      onProgress?.(Math.min(1, written / total))
      controller.enqueue(chunk)
    }
  }))
  await downloadFile(await zipBlob(counted), zipFilename)
}

async function zipBlob(stream: ReadableStream<Uint8Array>): Promise<Blob> {
  let piping = false
  try {
    const root = await navigator.storage.getDirectory()
    if (lastZip) await root.removeEntry(lastZip).catch(() => undefined)
    // Named like the exports, so a tab closed before it's cleared has it cleared on a later visit.
    lastZip = `shifteo-export-${Date.now()}.zip`
    const handle = await root.getFileHandle(lastZip, { create: true })
    const writable = await (handle as FileSystemFileHandle & { createWritable(): Promise<WritableStream> }).createWritable()
    piping = true
    await stream.pipeTo(writable)
    return await handle.getFile()
  } catch (error) {
    // Once piping has started the stream is spent, so only a failure before that can fall back.
    if (piping) throw error
    console.warn('[Shifteo] Building the ZIP in memory', error)
    return new Response(stream).blob()
  }
}

export function generateFileId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`
}

/** `name`, or `name-2`, `name-3`… so every file in a zip keeps its own name. */
export function uniqueName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name)
    return name
  }
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ''
  let n = 2
  while (used.has(`${base}-${n}${ext}`)) n++
  const next = `${base}-${n}${ext}`
  used.add(next)
  return next
}
