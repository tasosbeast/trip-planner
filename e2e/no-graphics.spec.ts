import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

// A browser that cannot draw the map, as many in the cloud are.
test.use({ launchOptions: { args: ['--disable-gpu', '--disable-software-rasterizer', '--disable-3d-apis'] } })

for (const [width, height] of [[1363, 936], [320, 640]] as const) {
  test(`says what to do when the browser cannot draw the map, at ${width} wide`, async ({ page }) => {
    await page.route(/openfreemap|routing\.openstreetmap\.de|transitous|overpass|nominatim|open-meteo/, (route) => route.abort())
    await page.setViewportSize({ width, height })
    await page.goto('/example')
    const toMap = page.getByRole('button', { name: 'Map', exact: true })
    if (width < 768) await toMap.click()
    const message = page.locator('.map-message')
    await expect(message).toHaveText('This browser can’t draw the map. Turn on graphics acceleration in its settings, or try another browser. Your plan still works.')
    // Loading it again would fail every time.
    await expect(message.getByRole('button')).toHaveCount(0)
    await page.getByRole('button', { name: 'Whole journey' }).click()
    await expect(message).toBeVisible()
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/no-graphics-${width}.png` })
    const box = (await message.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    if (width < 768) expect(box.y + box.height).toBeLessThanOrEqual((await toMap.boundingBox())!.y)
    expect((await new AxeBuilder({ page }).include('.trip-map').analyze()).violations.map((v) => v.id)).toEqual([])
  })
}
