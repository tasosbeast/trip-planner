import { expect, test, type Page } from '@playwright/test'

const stop = (page: Page, title: string) => page.locator('[data-stop]', { has: page.locator('.stop-title', { hasText: title }) })

test.beforeEach(async ({ page }) => {
  if (!process.env.SHOT) await page.route('https://tiles.openfreemap.org/**', (route) => route.fulfill({ json: { version: 8, sources: {}, layers: [] } }))
  await page.route(/routing\.openstreetmap\.de|transitous|overpass|nominatim|open-meteo/, (route) => route.abort())
})

for (const width of [1280, 390, 320]) {
  test(`the list says about when you get to stops without a time, as the calendar does, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/example')
    const market = stop(page, 'Time Out Market')
    const guess = await market.locator('.stop-guess').innerText()
    expect(guess).toMatch(/^about \d\d:\d[05]$/)
    // A time of your own is no estimate.
    await expect(stop(page, 'Gulbenkian Museum').locator('.stop-guess')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Check out Guesthouse in Baixa/ })).toContainText('by 11:00')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (process.env.SHOT) {
      await market.scrollIntoViewIfNeeded()
      await page.waitForTimeout(1500)
      await page.screenshot({ path: `${process.env.SHOT}/guess-${width}.png` })
    }

    // Pressing it goes straight to setting the time.
    await market.locator('.stop-guess').click()
    await expect(page.getByLabel('Arrive at Time Out Market')).toBeFocused()

    await page.getByRole('button', { name: 'Calendar', exact: true }).click()
    await expect(page.locator('.week-entry', { hasText: 'Time Out Market' })).toContainText(guess)
  })
}
