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
