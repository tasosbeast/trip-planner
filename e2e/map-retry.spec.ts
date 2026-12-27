import { expect, test } from '@playwright/test'

const STYLE = { version: 8, sources: {}, layers: [] }

test('a map that did not load can be loaded again, and the plan keeps what you added', async ({ page }) => {
  let broken = true
  await page.route('https://tiles.openfreemap.org/**', (route) => (broken ? route.abort() : route.fulfill({ json: STYLE })))
  await page.route(/routing\.openstreetmap\.de|transitous|overpass|nominatim|open-meteo/, (route) => route.abort())
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [
    { properties: { osm_type: 'N', osm_id: 4, name: 'Lisbon Cathedral', city: 'Lisbon', osm_key: 'tourism', osm_value: 'attraction' }, geometry: { coordinates: [-9.1326, 38.7098] } },
  ] } }))
  await page.goto('/example')
  const wednesday = page.getByRole('region', { name: 'Wednesday 12 May', exact: true })
  await wednesday.getByRole('button', { name: /^Add a stop to/ }).click()
  await page.keyboard.type('Lisbon Cathedral')
  await page.getByRole('button', { name: /^Lisbon Cathedral/ }).first().click()
  const added = wednesday.locator('.stop-title', { hasText: 'Lisbon Cathedral' })
  await expect(added).toHaveCount(1)

  const message = page.locator('.map-message')
  await expect(message).toContainText('The map could not load. Your plan still works.')
  await expect(message).not.toContainText('reload')
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/retry.png` })
  const again = message.getByRole('button', { name: 'Load the map again' })
  // Still no luck: it can be asked again.
  await again.click()
  await expect(again).toBeVisible()
  broken = false
  await again.click()
  await expect(message).toHaveCount(0)
  await expect(page.locator('.pin, .pin-group').first()).toBeVisible()
  await expect(added).toHaveCount(1)

  // Reloading the page keeps it too, and leaving the example starts it afresh.
  await page.reload()
  await expect(added).toHaveCount(1)
  await page.getByRole('link', { name: 'Leave the example' }).click()
  await page.goto('/example')
  await expect(wednesday.locator('.stop-title')).toHaveCount(4)
  await expect(added).toHaveCount(0)
})

test('days, stays and meals of the example survive a reload', async ({ page }) => {
  await page.route(/openfreemap|routing\.openstreetmap\.de|transitous|overpass|nominatim|open-meteo/, (route) => route.abort())
  await page.goto('/example')
  const friday = page.getByRole('region', { name: 'Friday 14 May', exact: true })
  await friday.getByRole('button', { name: 'Not needed: dinner' }).click()
  await page.getByRole('button', { name: 'Add a day', exact: true }).last().click()
  await expect(page.getByRole('region', { name: 'Sunday 16 May', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Sunday 16 May', exact: true })).toBeVisible()
  await expect(friday.getByText('Find a place for dinner')).toHaveCount(0)
  await expect(friday.getByText('Find a place for lunch')).toBeVisible()
})

test('on a phone the message has room above the buttons, and can be pressed', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.route(/openfreemap|routing\.openstreetmap\.de|transitous|overpass|nominatim|open-meteo/, (route) => route.abort())
  await page.goto('/example')
  await page.getByRole('button', { name: 'Map', exact: true }).click()
  const again = page.getByRole('button', { name: 'Load the map again' })
  await expect(again).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/retry-phone.png` })
  expect((await again.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  const message = (await page.locator('.map-message').boundingBox())!
  const bar = (await page.getByRole('button', { name: 'Map', exact: true }).boundingBox())!
  expect(message.x).toBeGreaterThanOrEqual(0)
  expect(message.y + message.height).toBeLessThanOrEqual(bar.y)
  await again.click()
  await expect(again).toBeVisible()
})
