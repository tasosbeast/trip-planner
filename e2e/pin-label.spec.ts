import { expect, test, type Page } from '@playwright/test'

const shot = async (page: Page, name: string) => { if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/label-${name}.png` }) }

/** How far the label of the chosen stop stays from the plan and from the edges of the map. Below zero, part of it is covered. */
const room = (page: Page) => page.evaluate(() => {
  const label = [...document.querySelectorAll('.pin-label')].find((l) => l.getClientRects().length > 0)
  if (!label) return null
  const box = label.getBoundingClientRect()
  const map = document.querySelector('.map-canvas')!.getBoundingClientRect()
  const panel = document.querySelector('.plan-panel')!.getBoundingClientRect()
  const left = window.innerWidth >= 768 ? panel.right : map.left
  return Math.round(Math.min(box.left - left, map.right - box.right, box.top - map.top, map.bottom - box.bottom))
})

test.beforeEach(async ({ page }) => {
  if (!process.env.SHOT) await page.route('https://tiles.openfreemap.org/**', (route) => route.fulfill({ json: { version: 8, sources: {}, layers: [] } }))
  await page.route(/routing\.openstreetmap\.de|transitous|overpass|nominatim|open-meteo/, (route) => route.abort())
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

for (const [width, height] of [[1431, 1072], [1024, 768], [800, 700]] as const) {
  test(`the name of the chosen stop is not behind the plan at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/example')
    for (const name of ['Cabo da Roca at sunset', 'Quinta da Regaleira', 'Pena Palace']) {
      await page.locator('button.stop', { hasText: name }).click()
      await expect(page.locator('.pin-label:visible')).toHaveText(name)
      await expect.poll(() => room(page), { message: name }).toBeGreaterThanOrEqual(4)
      if (name.startsWith('Cabo')) await shot(page, String(width))
    }
  })
}

test('the name stays in view while you move the map', async ({ page }) => {
  await page.setViewportSize({ width: 1431, height: 1072 })
  await page.goto('/example')
  await page.locator('button.stop', { hasText: 'Cabo da Roca at sunset' }).click()
  const pin = page.locator('.pin.is-selected')
  await expect.poll(() => room(page)).toBeGreaterThanOrEqual(4)
  const panel = (await page.locator('.plan-panel').boundingBox())!
  const drag = async (toX: number, toY: number) => {
    const at = (await pin.boundingBox())!
    const [dx, dy] = [toX - (at.x + at.width / 2), toY - (at.y + at.height / 2)]
    // From an empty part of the map, in steps that fit in the window.
    const from = { x: dx < 0 ? 1200 : 700, y: dy < 0 ? 900 : 300 }
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + dx, from.y + dy, { steps: 6 })
    // Standing still before letting go, so the map does not glide on.
    await page.waitForTimeout(250)
    await page.mouse.up()
  }
  for (const [name, x, y] of [['middle', 900, 500], ['right', 1405, 500], ['left', panel.x + panel.width + 20, 500], ['top', 900, 90], ['very top', 900, 28]] as const) {
    await drag(x, y)
    await expect.poll(() => room(page), { message: name }).toBeGreaterThanOrEqual(4)
    await shot(page, `drag-${name}`)
  }
})
