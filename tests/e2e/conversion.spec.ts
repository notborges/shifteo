import { expect, test } from '@playwright/test'

const fixturePath = Bun.fileURLToPath(new URL('./fixtures/checker.png', import.meta.url))

test('converts a PNG to JPEG in the browser', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Smaller files. Same picture.')

  await page.getByRole('radio', { name: 'JPEG', exact: true }).click()
  await page.locator('input[type="file"]').setInputFiles(fixturePath)

  const item = page.getByRole('option', { name: /checker\.png/ })
  await expect(item).toBeVisible()
  await expect(item).toHaveAccessibleName(/checker\.png, .*(KB|B), [−+]?\d+%/, { timeout: 60000 })
  await expect(page.locator('.tag--right .tag__title')).toHaveText('JPEG')

  const download = page.getByRole('button', { name: 'Download this image' })
  await expect(download).toBeEnabled()
})
