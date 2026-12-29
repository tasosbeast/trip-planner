import { expect, test } from '@playwright/test'

test('zooming in close tilts the map, zooming out lays it flat again', async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', (route) => route.fulfill({ json: { version: 8, sources: {}, layers: [] } }))
  await page.goto('/example')
  const compass = page.locator('.maplibregl-ctrl-compass .maplibregl-ctrl-icon')
  // One day is seen from close by, all of them from above.
  await expect(compass).toHaveAttribute('style', /rotateX\(45deg\)/)
  await page.getByRole('button', { name: 'All days' }).click()
  await expect(compass).toHaveAttribute('style', /rotateX\(0deg\)/)
  await page.waitForTimeout(1500)
  await page.mouse.move(860, 400)
  const wheel = async (by: number) => {
    for (let i = 0; i < 14; i++) {
      await page.mouse.wheel(0, by)
      await page.waitForTimeout(60)
    }
  }
  await wheel(-300)
  await expect(compass).toHaveAttribute('style', /rotateX\(45deg\)/)
  await wheel(300)
  await expect(compass).toHaveAttribute('style', /rotateX\(0deg\)/)
})
