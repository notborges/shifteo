// Renders og.html to the share images in public/, in the installed Google Chrome:
// og-image.jpg for the site, and og-video.jpg for the video page and its guide, each in English and
// as -pt and -es for the other languages.
// Run with: bun scripts/og/render.mjs
import { chromium } from '@playwright/test'

const page = new URL('./og.html', import.meta.url)
const IMAGES = ['', 'pt', 'es'].flatMap(lang => [
  { variant: '', lang, file: `og-image${lang ? `-${lang}` : ''}.jpg` },
  { variant: 'video', lang, file: `og-video${lang ? `-${lang}` : ''}.jpg` }
])

const browser = await chromium.launch({ channel: 'chrome', chromiumSandbox: true, headless: true })
for (const { variant, lang, file } of IMAGES) {
  const tab = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
  const query = new URLSearchParams({ ...(variant && { v: variant }), ...(lang && { lang }) })
  await tab.goto(`${page.href}?${query}`)
  await tab.evaluate(() => window.ogReady)
  const out = Bun.fileURLToPath(new URL(`../../public/${file}`, import.meta.url))
  await tab.screenshot({ path: out, type: 'jpeg', quality: 88 })
  await tab.close()
  console.log(`Wrote ${out}`)
}
await browser.close()
