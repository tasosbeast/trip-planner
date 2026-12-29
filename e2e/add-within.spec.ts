import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const day = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const scrolled = (page: Page) => page.locator('.plan-panel').evaluate((e) => Math.round(e.scrollTop))
const shot = async (page: Page, name: string) => { if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/within-${name}.png` }) }

test.beforeEach(async ({ page }) => {
  await page.route(/openfreemap|routing\.openstreetmap\.de|transitous|overpass|nominatim|open-meteo/, (route) => route.abort())
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [
    { properties: { osm_type: 'N', osm_id: 4, name: 'Lisbon Cathedral', city: 'Lisbon', osm_key: 'tourism', osm_value: 'attraction' }, geometry: { coordinates: [-9.1326, 38.7098] } },
  ] } }))
})

for (const [width, height] of [[375, 760], [1363, 800]] as const) {
  test(`a stop is added where you pressed, without losing your place, at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/example')
    const friday = day(page, 'Friday 14 May')
    const add = friday.getByRole('button', { name: /^Add a stop to/ })
    await add.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    const before = await scrolled(page)
    expect(before).toBeGreaterThan(500)
    const at = (await add.boundingBox())!.y
    await add.click()
    const box = friday.getByRole('searchbox', { name: 'Add a place to Friday 14 May' })
    await expect(box).toBeFocused()
    expect(Math.abs((await box.boundingBox())!.y - at)).toBeLessThan(height / 3)
    expect(Math.abs(await scrolled(page) - before)).toBeLessThan(height / 3)
    await page.keyboard.type('Lisbon Cathedral')
    const found = friday.getByRole('button', { name: /^Lisbon Cathedral/ })
    await expect(found).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: /without a location/ })).toBeInViewport({ ratio: 1 })
    await shot(page, String(width))
    expect((await new AxeBuilder({ page }).include('.plan-panel').analyze()).violations.map((v) => v.id)).toEqual([])
    await found.click()
    const added = friday.locator('.stop-title', { hasText: 'Lisbon Cathedral' })
    await expect(added).toBeInViewport()
    await expect(box).toHaveCount(0)
    await expect(add).toBeVisible()
    expect(await scrolled(page)).toBeGreaterThan(500)
  })
}

test('the search in a day closes when you leave it, and keeps what you wrote', async ({ page }) => {
  await page.goto('/example')
  const ideas = day(page, 'Ideas')
  const add = ideas.getByRole('button', { name: /^Add a stop to/ })
  await add.click()
  const box = ideas.getByRole('searchbox', { name: 'Add a place to Ideas' })
  await expect(box).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)
  await expect(add).toBeFocused()
  // Another day takes over.
  await add.click()
  await day(page, 'Friday 14 May').getByRole('button', { name: /^Add a stop to/ }).click()
  await expect(box).toHaveCount(0)
  const friday = day(page, 'Friday 14 May').getByRole('searchbox')
  await expect(friday).toBeFocused()
  // What is pressed elsewhere still happens.
  await day(page, 'Friday 14 May').locator('.stop', { hasText: 'Pena Palace' }).click()
  await expect(friday).toHaveCount(0)
  await expect(day(page, 'Friday 14 May').locator('.stop', { hasText: 'Pena Palace' })).toHaveAttribute('aria-pressed', 'true')
  await add.click()
  await page.keyboard.type('Quiet bench')
  await page.getByRole('heading', { name: 'Lisbon in May' }).click()
  await expect(box).toHaveValue('Quiet bench')
  await expect(ideas.getByRole('button', { name: /without a location/ })).toHaveCount(0)
  await box.click()
  await ideas.getByRole('button', { name: 'Add “Quiet bench” without a location' }).click()
  await expect(ideas.locator('.stop-title', { hasText: 'Quiet bench' })).toHaveCount(1)
})
