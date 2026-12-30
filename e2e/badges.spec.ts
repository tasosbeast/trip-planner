import { expect, test, type Page } from '@playwright/test'

/** The travel times on the map that cover each other, a pin or a group. */
const covered = (page: Page) => page.evaluate(() => {
  const shown = [...document.querySelectorAll('.travel-badge')].map((b) => ({ name: b.getAttribute('aria-label'), box: b.getBoundingClientRect() })).filter(({ box }) => box.width > 0)
  const pins = [...document.querySelectorAll('.trip-map :is(.pin-group:not(.is-faded) .pin-count, .stay-pin:not(.is-away))')].map((b) => ({ name: b.textContent || 'stay', box: b.getBoundingClientRect() })).filter(({ box }) => box.width > 0)
  const round = [...document.querySelectorAll('.trip-map .pin:not(.is-faded) .pin-dot')].map((b) => ({ name: b.textContent, box: b.getBoundingClientRect() })).filter(({ box }) => box.width > 0)
  const onStop = shown.flatMap((a) => round.filter(({ box }) => {
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    return Math.hypot(Math.max(a.box.left - x, 0, x - a.box.right), Math.max(a.box.top - y, 0, y - a.box.bottom)) < box.width / 2 - 1
  }).map((b) => `${a.name} / stop ${b.name}`))
  return [...onStop, ...shown.flatMap((a, i) => [...shown.slice(i + 1), ...pins]
    .filter((b) => a.box.left < b.box.right && b.box.left < a.box.right && a.box.top < b.box.bottom && b.box.top < a.box.bottom)
    .map((b) => `${a.name} / ${b.name}`))]
})

test.beforeEach(async ({ page }) => {
  if (!process.env.SHOT) await page.route('https://tiles.openfreemap.org/**', (route) => route.fulfill({ json: { version: 8, sources: {}, layers: [] } }))
  await page.route(/routing\.openstreetmap\.de|transitous|overpass|nominatim|open-meteo/, (route) => route.abort())
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

for (const [width, height] of [[1431, 1072], [375, 760]] as const) {
  test(`travel times on the map do not cover each other or the stops at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/example')
    if (width < 768) await page.getByRole('button', { name: 'Map', exact: true }).click()
    for (let day = 0; day < 4; day++) {
      if (day > 0) await page.getByRole('button', { name: 'Day after' }).click()
      await page.waitForTimeout(500)
      expect(await covered(page), `day ${day + 1}`).toEqual([])
    }
    await page.getByRole('button', { name: 'All days' }).click()
    await expect(page.locator('.travel-badge:visible').first()).toBeVisible()
    // Lets the map settle on the whole trip.
    await page.waitForTimeout(500)
    if (process.env.SHOT) await page.waitForTimeout(3000)
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/badges-${width}.png` })
    expect(await covered(page)).toEqual([])
    if (width > 768) {
      // To and from the airport run side by side, and both times can be read.
      const taxis = page.locator('.travel-badge[aria-label^="Taxi"] .travel-time:visible')
      expect(await taxis.count()).toBeGreaterThanOrEqual(3)
    }
    for (const button of ['Zoom in', 'Zoom in', 'Zoom out', 'Zoom out', 'Zoom out']) {
      await page.getByRole('button', { name: button }).click()
      await page.waitForTimeout(400)
      expect(await covered(page), button).toEqual([])
    }
  })
}
