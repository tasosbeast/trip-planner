import { expect, test, type Page } from '@playwright/test'

const shot = async (page: Page, name: string) => { if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/pins-${name}.png` }) }
const group = (page: Page, name: RegExp) => page.locator('.pin-group').and(page.getByRole('button', { name }))

test.beforeEach(async ({ page }) => {
  if (!process.env.SHOT) await page.route('https://tiles.openfreemap.org/**', (route) => route.fulfill({ json: { version: 8, sources: {}, layers: [] } }))
  await page.route(/routing\.openstreetmap\.de|transitous|overpass|nominatim|open-meteo/, (route) => route.abort())
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 760 }, hasTouch: true })

  test('two stops that cover each other can be told apart', async ({ page }) => {
    await page.goto('/example')
    await page.getByRole('button', { name: 'Map', exact: true }).tap()
    await page.getByRole('button', { name: 'All days' }).tap()
    const sintra = group(page, /Pena Palace.*Quinta da Regaleira|Quinta da Regaleira.*Pena Palace/)
    await expect(sintra.locator('.pin-count')).toHaveText('2–3')
    await expect(page.locator('.pin').and(page.getByRole('button', { name: 'Pena Palace' }))).toHaveCount(0)
    await shot(page, 'overview')
    await sintra.tap()

    const pin = (name: string) => page.locator('.pin').and(page.getByRole('button', { name }))
    await expect(pin('Pena Palace')).toBeVisible()
    await expect(pin('Quinta da Regaleira')).toBeVisible()
    const [pena, regaleira] = [(await pin('Pena Palace').boundingBox())!, (await pin('Quinta da Regaleira').boundingBox())!]
    expect(Math.hypot(pena.x - regaleira.x, pena.y - regaleira.y)).toBeGreaterThan(40)
    await shot(page, 'apart')
    await pin('Pena Palace').tap()
    await expect(pin('Pena Palace').locator('.pin-label')).toBeVisible()
    // The map stays where you are looking, so the other one can still be chosen.
    await pin('Quinta da Regaleira').tap()
    await expect(pin('Quinta da Regaleira').locator('.pin-label')).toBeVisible()
    await shot(page, 'chosen')
  })
})

test('a group does not look like a stop, and names its places', async ({ page }) => {
  await page.setViewportSize({ width: 1431, height: 1072 })
  await page.goto('/example')
  await page.getByRole('button', { name: 'All days' }).click()
  const sintra = group(page, /Pena Palace.*Quinta da Regaleira|Quinta da Regaleira.*Pena Palace/)
  await expect(sintra.locator('.pin-count')).toHaveText('2–3')
  const names = sintra.locator('.pin-names')
  await expect(names).toBeHidden()
  await shot(page, 'groups')
  await sintra.hover()
  await expect(names).toBeVisible()
  await expect(names.locator('span')).toHaveText(['2 Pena Palace', '3 Quinta da Regaleira'])
  await shot(page, 'names')
  await page.mouse.move(900, 900)
  await expect(names).toBeHidden()

  // The same from the keyboard, and never behind the plan or outside the map.
  const groups = page.locator('.pin-group')
  for (let i = 0; i < await groups.count(); i++) {
    await page.keyboard.press('Shift')
    await groups.nth(i).focus()
    const box = (await groups.nth(i).locator('.pin-names').boundingBox())!
    await expect(groups.nth(i).locator('.pin-names')).toBeVisible()
    expect(box.x).toBeGreaterThan(432)
    expect(box.x + box.width).toBeLessThan(1431)
    expect(box.y).toBeGreaterThan(0)
  }
})

test('stops in the same place open a list', async ({ page }) => {
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { type: 'FeatureCollection', features: [
    { type: 'Feature', geometry: { type: 'Point', coordinates: [-9.3906, 38.7876] }, properties: { name: 'Palace cafe', city: 'Sintra', country: 'Portugal', osm_id: 1, osm_type: 'N', osm_key: 'amenity', osm_value: 'cafe' } },
  ] } }))
  await page.goto('/example')
  const day = page.getByRole('region', { name: /Friday 14 May/ })
  await day.getByRole('button', { name: /^Add a stop to/ }).click()
  await page.keyboard.type('Palace cafe')
  await page.getByRole('button', { name: 'Palace cafe Sintra, Portugal' }).click()
  await day.locator('.stop', { hasText: 'Palace cafe' }).click()

  const both = group(page, /(?=.*Pena Palace)(?=.*Palace cafe)/)
  const list = page.getByRole('list', { name: 'Places here' })
  // From the keyboard it works too. First they come apart from what is near, and then only these two are left.
  await expect(async () => {
    if (await list.isHidden()) await both.press('Enter')
    await expect(list).toBeVisible({ timeout: 500 })
  }).toPass()
  await expect(list.getByRole('button')).toHaveText(['Pena Palace', 'Palace cafe'])
  await expect(list.getByRole('button').first()).toBeFocused()
  await shot(page, 'list')
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  await expect(both).toBeFocused()

  await both.click()
  await list.getByRole('button', { name: 'Palace cafe' }).click()
  await expect(list).toHaveCount(0)
  await expect(day.locator('.stop', { hasText: 'Palace cafe' })).toHaveAttribute('aria-pressed', 'true')
  await shot(page, 'list-chosen')
})
