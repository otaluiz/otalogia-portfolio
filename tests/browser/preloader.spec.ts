import { expect, test } from '@playwright/test'

for (const width of [1440, 390]) {
  test(`page loads immediately interactive without a blocking preloader at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.route('https://fonts.googleapis.com/**', route => route.abort())
    await page.goto('/')
    await expect(page.locator('.entry-preloader')).toHaveCount(0)
    await expect(page.locator('.otalogia-page')).not.toHaveAttribute('inert', '')
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('h1')).toBeVisible()
  })
}

test('reduced motion renders the page immediately without blocking', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('https://fonts.googleapis.com/**', route => route.abort())
  await page.goto('/')
  await expect(page.locator('.entry-preloader')).toHaveCount(0)
  await expect(page.locator('.otalogia-page')).not.toHaveAttribute('inert', '')
  await expect(page.locator('#inicio')).toBeVisible()
})
