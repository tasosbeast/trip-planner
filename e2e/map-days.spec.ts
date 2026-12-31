import { expect, test, type Locator, type Page } from '@playwright/test'

const shot = async (page: Page, name: string) => {
  if (!process.env.SHOT) return
  await page.waitForTimeout(2500)
  await page.screenshot({ path: `${process.env.SHOT}/mapdays-${name}.png` })
}
const shows = (page: Page, name: string) => page.getByRole('group', { name: 'What the map shows' }).getByRole('button', { name })
/** The numbers of the stops that stand out on the map, those in groups too. */
const numbers = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.pin.is-filled:not(.is-faded) .pin-dot, .pin-group:not(.is-faded) .pin-count')]
  .filter((e) => e.getClientRects().length > 0)
  .flatMap((e) => (e.firstChild?.textContent ?? '').split(', ').flatMap((run) => {
    const [from, to = from] = run.split('–').map(Number)
    return Array.from({ length: to! - from! + 1 }, (_, i) => from! + i)
  })).sort((a, b) => a - b))

/** The numbers next to the stops of a day in the list. */
const listed = async (day: Locator) => (await day.locator('.station').allTextContents()).filter((t) => /^\d+$/.test(t)).map(Number)

test.beforeEach(async ({ page }) => {
  if (!process.env.SHOT) await page.route('https://tiles.openfreemap.org/**', (route) => route.fulfill({ json: { version: 8, sources: {}, layers: [] } }))
  await page.route(/routing\.openstreetmap\.de|transitous|overpass|nominatim|open-meteo/, (route) => route.abort())
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

for (const [width, height] of [[1363, 800], [800, 700], [375, 760], [320, 640]] as const) {
  test(`the map starts on the first day, with the numbers of the list, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/example')
    const isPhone = width < 768
    const first = page.locator('.day:not(.ideas)').first()
    await expect(first.locator('.stop').first()).toBeVisible()
    const wanted = await listed(first)
    expect(wanted.length).toBeGreaterThan(2)
    if (isPhone) await page.getByRole('button', { name: 'Map', exact: true }).click()
    await expect(shows(page, 'One day')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Day before' })).toBeDisabled()
    await expect.poll(() => numbers(page)).toEqual(wanted)
    await shot(page, `first-${width}`)

    // Nothing lies over anything else, or outside the map.
    const boxes = await page.evaluate(() => ['.journey-switch', '.day-switch', '.maplibregl-ctrl-top-right', '.maplibregl-ctrl-attrib', '.plan-panel', '.pin.is-filled:not([hidden])', '.pin-group:not(.is-faded)'].flatMap((s) => [...document.querySelectorAll(s)].map((e) => ({ s, e }))).map(({ s, e }) => {
      const box = e.getBoundingClientRect()
      return { s, left: box.left, right: box.right, top: box.top, bottom: box.bottom, shown: box.width > 0 && getComputedStyle(e).visibility === 'visible' }
    }).filter((b) => b.shown))
    const isStop = (s: string) => s.startsWith('.pin')
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) {
      if (isStop(a.s) && isStop(b.s)) continue
      expect(a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom, `${a.s} over ${b.s}`).toBe(false)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    for (const b of boxes.slice(0, 2)) expect(b.left).toBeGreaterThanOrEqual(0)

    // One day further, the map and the list go together.
    await page.getByRole('button', { name: 'Day after' }).click()
    const second = page.locator('.day:not(.ideas)').nth(1)
    await expect.poll(() => numbers(page)).toEqual(await listed(second))
    if (!isPhone) await expect(second).toBeInViewport()

    await shows(page, 'All days').click()
    await expect(page.getByRole('group', { name: 'Day on the map' })).toHaveCount(0)
    await shot(page, `all-${width}`)
    await shows(page, 'One day').click()
    await expect(page.getByRole('group', { name: 'Day on the map' })).toContainText('Thu 13 May')
  })
}

test('pointing at a stop in the list shows it on the map, and the other way round', async ({ page }) => {
  await page.setViewportSize({ width: 1363, height: 800 })
  await page.goto('/example')
  const row = page.locator('[data-stop]').first()
  const title = await row.locator('.stop-title').innerText()
  await page.waitForTimeout(500)
  await row.locator('.stop').hover()
  await expect(page.locator('.trip-map .is-pointed')).toHaveCount(1)
  await expect(page.locator('.pin-label.is-pointer')).toHaveText(title)
  await shot(page, 'pointed')
  await page.mouse.move(1000, 700)
  await expect(page.locator('.is-pointed')).toHaveCount(0)

  const pin = page.locator('.pin.is-filled:not([hidden])').first()
  const name = (await pin.getAttribute('aria-label'))!.replace(/, stop \d+$/, '')
  await pin.hover()
  await expect(page.locator('[data-stop].is-pointed .stop-title')).toHaveText(name)
  // Choosing it while pointing leaves one name on it.
  await pin.click()
  await expect(page.locator('.pin-label:visible')).toHaveCount(1)
})

test('the airport has an icon that says its name and opens the ticket', async ({ page }) => {
  await page.setViewportSize({ width: 1363, height: 800 })
  await page.goto('/example')
  await shows(page, 'All days').click()
  // Used twice, but there once.
  const airport = page.getByRole('button', { name: 'Flight: Lisbon (LIS)' })
  await expect(airport).toHaveCount(1)
  await page.waitForTimeout(500)
  await airport.hover()
  await expect(page.locator('.pin-label.is-pointer')).toHaveText('Lisbon (LIS)')
  await shot(page, 'airport')
  await airport.click()
  await expect(page.getByRole('dialog', { name: 'Athens to Lisbon' })).toBeVisible()
})

test('pointing at the hotel in the list shows it on the map, and the other way round', async ({ page }) => {
  await page.setViewportSize({ width: 1363, height: 800 })
  await page.goto('/example')
  const row = page.locator('.day [data-stay]').first()
  const id = (await row.getAttribute('data-stay'))!
  await page.waitForTimeout(500)
  await row.hover()
  const lit = page.locator('.trip-map .is-pointed')
  await expect(lit).toHaveCount(1)
  const title = await page.locator('.pin-label.is-pointer').innerText()
  await expect(row).toContainText(title)
  await shot(page, 'hotel')
  await page.mouse.move(1000, 700)
  await expect(page.locator('.is-pointed')).toHaveCount(0)

  // On a day further on it may stand alone. Its own pin lights up every day you sleep there.
  const pin = page.locator('.stay-marker:not([hidden]) .stay-pin')
  for (let i = 0; i < 3 && (await pin.count()) === 0; i++) await page.getByRole('button', { name: 'Day after' }).click()
  await pin.first().hover()
  await expect(page.locator('.pin-label.is-pointer')).toBeVisible()
  await expect(page.locator(`[data-stay="${id}"].is-pointed`)).toHaveCount(await page.locator(`[data-stay="${id}"]`).count())
  await shot(page, 'hotel-pin')
})
