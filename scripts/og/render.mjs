// Renders og.html to public/og-image.jpg in the installed Google Chrome.
// Run with: bun scripts/og/render.mjs
import { chromium } from '@playwright/test'

const page = new URL('./og.html', import.meta.url)
const out = new URL('../../public/og-image.jpg', import.meta.url)

const browser = await chromium.launch({ channel: 'chrome', chromiumSandbox: true, headless: true })
const tab = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
await tab.goto(page.href)
await tab.evaluate(() => document.fonts.ready)
await tab.screenshot({ path: Bun.fileURLToPath(out), type: 'jpeg', quality: 88 })
await browser.close()
console.log(`Wrote ${Bun.fileURLToPath(out)}`)
