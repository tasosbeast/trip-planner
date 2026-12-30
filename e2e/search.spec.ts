import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const CATHEDRAL = { json: { features: [
  { properties: { osm_type: 'N', osm_id: 4, name: 'Lisbon Cathedral', city: 'Lisbon', osm_key: 'tourism', osm_value: 'attraction' }, geometry: { coordinates: [-9.1326, 38.7098] } },
] } }
const search = (page: Page) => page.getByRole('searchbox', { name: 'Add a place or an idea' })
const byName = (page: Page) => page.getByRole('button', { name: /without a location/ })

test.beforeEach(async ({ page }) => {
  await page.route(/openfreemap|routing\.openstreetmap\.de|transitous|overpass|nominatim|open-meteo/, (route) => route.abort())
})

for (const width of [375, 1280]) {
  test(`says that it is searching, and offers a stop without a location only after that, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 760 })
    let answer = () => {}
    const asked = new Promise<void>((resolve) => { answer = resolve })
    await page.route('https://photon.komoot.io/**', async (route) => { await asked; await route.fulfill(CATHEDRAL) })
    await page.goto('/example')
    await search(page).fill('Lisbon Cathedral')
    // From the first letter on, before the search is even sent.
    await expect(page.getByText('Searching for places…')).toBeVisible({ timeout: 300 })
    await expect(byName(page)).toHaveCount(0)
    await page.waitForTimeout(500)
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/search-${width}-waiting.png` })
    expect((await new AxeBuilder({ page }).include('.add-place').analyze()).violations.map((v) => v.id)).toEqual([])
    answer()
    const found = page.getByRole('button', { name: 'Lisbon Cathedral Lisbon' })
    await expect(found).toBeVisible()
    await expect(page.getByText('Searching for places…')).toHaveCount(0)
    await expect(byName(page)).toBeVisible()
    expect((await byName(page).boundingBox())!.y).toBeGreaterThan((await found.boundingBox())!.y)
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/search-${width}-found.png` })
  })
}

test('a slow search does not keep you waiting', async ({ page }) => {
  await page.route('https://photon.komoot.io/**', () => {})
  await page.goto('/example')
  await search(page).fill('Secret beach')
  await expect(byName(page)).toHaveCount(0)
  await expect(byName(page)).toBeVisible({ timeout: 4000 })
  await byName(page).click()
  await expect(page.locator('.stop-title', { hasText: 'Secret beach' })).toHaveCount(1)
})

test('the search in a form says so too', async ({ page }) => {
  let answer = () => {}
  const asked = new Promise<void>((resolve) => { answer = resolve })
  await page.route('https://photon.komoot.io/**', async (route) => { await asked; await route.fulfill(CATHEDRAL) })
  await page.goto('/example')
  await page.getByRole('region', { name: 'Friday 14 May' }).getByRole('button', { name: 'Find a place for lunch' }).click()
  const finder = page.getByRole('dialog', { name: 'Find a place for lunch' })
  await finder.getByLabel('Somewhere else').fill('Lisbon Cathedral')
  await expect(finder.getByText('Searching for places…')).toBeVisible()
  answer()
  await expect(finder.getByRole('button', { name: 'Lisbon Cathedral Lisbon' })).toBeVisible()
  await expect(finder.getByText('Searching for places…')).toHaveCount(0)
})

for (const width of [375, 1280]) {
  test(`says when a place is already in the trip, and still adds it, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 760 })
    await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [
      { properties: { osm_type: 'W', osm_id: 7, name: 'Tower of Belém', city: 'Lisbon', osm_key: 'tourism', osm_value: 'attraction' }, geometry: { coordinates: [-9.2159, 38.6916] } },
      { properties: { osm_type: 'N', osm_id: 8, name: 'Belém Tower Kiosk', city: 'Lisbon', osm_key: 'amenity', osm_value: 'cafe' }, geometry: { coordinates: [-9.2125, 38.6935] } },
    ] } }))
    await page.goto('/example')
    await search(page).fill('Tower of Belém')
    const results = page.locator('.place-results button')
    await expect(results.nth(0).locator('.already')).toHaveText('Already on Thursday 13 May, as Belém Tower')
    await expect(results.nth(1).locator('.already')).toHaveCount(0)
    expect((await new AxeBuilder({ page }).include('.add-place').analyze()).violations.map((v) => v.id)).toEqual([])
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/already-${width}.png` })
    // Going twice is fine.
    await results.nth(0).click()
    await expect(page.locator('.stop-title', { hasText: 'Tower of Belém' })).toHaveCount(1)
  })
}
