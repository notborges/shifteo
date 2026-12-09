// Renders each route of the built app in the installed Google Chrome and saves the result as static HTML,
// so crawlers, link previews and readers get the page's text, links and metadata on the first request.
// The client still mounts over it as before.
import { chromium } from '@playwright/test'
import { join } from 'node:path'

import seoData from '../src/app/seo-data.json' with { type: 'json' }

/** Other languages live under their code: /pt, /pt/privacy, and /pt/404 for missing pages under /pt. */
const LOCALES = ['', 'pt', 'es']

/**
 * Each route in each language, and the file Cloudflare serves it from: /privacy from privacy.html,
 * /pt from pt.html, /pt/privacy from pt/privacy.html, and unknown paths from the nearest 404.html.
 */
const PAGES = LOCALES.flatMap(code => seoData.map(({ path }) => {
  const full = code ? (path === '/' ? `/${code}` : `/${code}${path}`) : path
  return { path: full, file: full === '/' ? 'index.html' : `${full.slice(1)}.html` }
}))

const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' }

async function prerender(dist) {
  const shell = await Bun.file(join(dist, 'index.html')).text()
  const server = Bun.serve({
    port: 0,
    async fetch(req) {
      const { pathname } = new URL(req.url)
      const file = Bun.file(join(dist, decodeURIComponent(pathname)))
      if (pathname !== '/' && await file.exists()) {
        const type = TYPES[pathname.slice(pathname.lastIndexOf('.'))]
        return new Response(file, type ? { headers: { 'Content-Type': type } } : undefined)
      }
      return new Response(shell, { headers: { 'Content-Type': 'text/html' } })
    }
  })

  const browser = await chromium.launch({ channel: 'chrome', chromiumSandbox: true, headless: true })
  try {
    const context = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } })
    for (const { path, file } of PAGES) {
      const tab = await context.newPage()
      await tab.goto(new URL(path, server.url).href, { waitUntil: 'networkidle' })
      await tab.waitForSelector('#app > *')
      const html = await tab.evaluate(async () => {
        await document.fonts.ready
        return `<!DOCTYPE html>\n${document.documentElement.outerHTML}\n`
      })
      // Links the app added at runtime carry the local server's origin.
      await Bun.write(join(dist, file), html.replaceAll(server.url.origin, ''))
      await tab.close()
    }
  } finally {
    await browser.close()
    server.stop(true)
  }
  console.log(`[prerender] Rendered ${PAGES.map(p => p.path).join(', ')}`)
}

/** Runs after the bundle is written and before the service worker is generated, so it precaches the final HTML. */
export default function prerenderPlugin() {
  let dist = ''
  return {
    name: 'prerender',
    apply: 'build',
    configResolved(config) {
      dist = config.build.outDir.startsWith('/') ? config.build.outDir : join(config.root, config.build.outDir)
    },
    closeBundle: {
      order: 'pre',
      sequential: true,
      handler: () => prerender(dist)
    }
  }
}
