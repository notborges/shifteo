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

test('makes it smaller by itself when the encoder gives up at this size', async ({ page }) => {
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

  // The preview finds out first, and says so under Resolution.
  await expect(page.getByText(/Lowered: the encoder stopped at 1080p/)).toBeVisible({ timeout: 30000 })
  await page.getByRole('button', { name: /Export video/ }).click()
  await expect(page.locator('.shift b')).toHaveText('Download', { timeout: 60000 })
  await expect(page.locator('.tag--right .tag__dim')).toContainText('1280 × 720')
})

test('exports several videos, one after another', async ({ page }) => {
  const sample = 'public/samples/kuehlungsborn-beach.mov'
  await page.goto('/video')
  await page.locator('input[type="file"]').setInputFiles([sample, sample])
  await expect(page.getByRole('listbox', { name: 'Videos' }).getByRole('option')).toHaveCount(2)
  await expect(page.locator('.shift b')).toHaveText('Export 2 videos', { timeout: 30000 })

  await page.getByRole('radio', { name: '480p' }).click()
  await page.locator('.shift').click()
  await expect(page.locator('.shift b')).toHaveText('Download all', { timeout: 90000 })

  const download = page.waitForEvent('download')
  await page.locator('.shift').click()
  expect((await download).suggestedFilename()).toMatch(/\.zip$/)
})

test('opens a moving GIF as a clip and makes a GIF and an animated WebP of it', async ({ page }) => {
  await page.goto('/video')
  await page.locator('input[type="file"]').setInputFiles(['tests/e2e/fixtures/bouncing.gif', 'tests/e2e/fixtures/still.gif'])
  await expect(page.locator('.info__name')).toHaveText('bouncing.gif', { timeout: 30000 })
  // The still one is a picture: it waits on the image page.
  await expect(page.getByRole('link', { name: /Images/ }).first()).toContainText('1')

  for (const [format, ext] of [['GIF', 'gif'], ['WebP', 'webp']] as const) {
    await page.getByRole('radio', { name: format, exact: true }).click()
    await expect(page.locator('.shift b')).toHaveText(new RegExp(`Export (${format}|again)`))
    await page.locator('.shift').click()
    await expect(page.locator('.shift b')).toHaveText('Download', { timeout: 60000 })
    const download = page.waitForEvent('download')
    await page.locator('.shift').click()
    expect((await download).suggestedFilename()).toBe(`bouncing.${ext}`)
  }
})

test('saves only the sound as an M4A, leaving out clips with none', async ({ page }) => {
  await page.goto('/video')
  await page.locator('input[type="file"]').setInputFiles(['public/samples/kuehlungsborn-beach.mov', 'tests/e2e/fixtures/bouncing.gif'])
  await expect(page.getByRole('listbox', { name: 'Videos' }).getByRole('option')).toHaveCount(2)
  await page.getByRole('radio', { name: 'M4A', exact: true }).click()
  await expect(page.getByRole('option', { name: /bouncing\.gif, No sound/ })).toBeVisible({ timeout: 30000 })
  await expect(page.locator('.shift b')).toHaveText('Export M4A')

  await page.locator('.shift').click()
  await expect(page.locator('.shift b')).toHaveText('Download', { timeout: 60000 })
  const download = page.waitForEvent('download')
  await page.locator('.shift').click()
  expect((await download).suggestedFilename()).toBe('kuehlungsborn-beach.m4a')
})
