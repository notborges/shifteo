import { expect, test } from '@playwright/test'

test('compresses the sample video to MP4 in the browser', async ({ page }) => {
  await page.goto('/video')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Smaller videos. Same moment.')

  await page.getByRole('button', { name: /Try it on this clip/ }).click()
  await expect(page.locator('.info__name')).toHaveText('kuehlungsborn-beach.mov', { timeout: 30000 })
  await expect(page.locator('.tag--right .tag__meta')).toContainText('Preview', { timeout: 30000 })

  await page.getByRole('radio', { name: '720p' }).click()
  await page.getByRole('button', { name: /Export video/ }).click()

  await expect(page.locator('.shift b')).toHaveText('Download', { timeout: 60000 })
  await expect(page.locator('.tag--right .tag__title')).toHaveText('Exported · MP4')
  await expect(page.locator('.tag--right .tag__dim')).toContainText('1280 × 720')
})

test('offers a smaller size when the encoder gives up at this one', async ({ page }) => {
  // Make the worker's encoder fail above 720p, as some phone hardware does after saying yes.
  await page.route(/video\.worker\.ts/, async (route) => {
    const res = await route.fetch()
    const shim = `
      const RealEncoder = VideoEncoder
      globalThis.VideoEncoder = class extends RealEncoder {
        configure(c) { if (c.width * c.height > 1280 * 720) throw new DOMException('Encoding failed', 'EncodingError'); return super.configure(c) }
      }
      VideoEncoder.isConfigSupported = RealEncoder.isConfigSupported.bind(RealEncoder)
    `
    await route.fulfill({ response: res, body: `${shim}\n${await res.text()}` })
  })
  await page.goto('/video')
  await page.getByRole('button', { name: /Try it on this clip/ }).click()
  await expect(page.locator('.info__name')).toHaveText('kuehlungsborn-beach.mov', { timeout: 30000 })

  await expect(page.locator('.shift b')).toHaveText('Try at 720p', { timeout: 30000 })
  await page.locator('.shift').click()
  await expect(page.locator('.shift b')).toHaveText('Download', { timeout: 60000 })
  await expect(page.locator('.tag--right .tag__dim')).toContainText('1280 × 720')
  await expect(page.getByRole('radio', { name: '720p' })).toHaveAttribute('aria-checked', 'true')
})
