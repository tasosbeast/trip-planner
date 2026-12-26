import { expect, test } from '@playwright/test'

test('a suggested time fits the calendar, and one that overlaps is pointed out', async ({ page }) => {
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { type: 'FeatureCollection', features: [
    { type: 'Feature', geometry: { type: 'Point', coordinates: [-9.1326, 38.7098] }, properties: { name: 'Lisbon Cathedral', city: 'Lisbon', country: 'Portugal', osm_id: 1, osm_type: 'N', osm_key: 'amenity', osm_value: 'place_of_worship' } },
  ] } }))
  await page.route(/routing\.openstreetmap\.de|transitous|overpass|nominatim/, (route) => route.abort())
  await page.goto('/example')
  const day = page.getByRole('region', { name: /Wednesday 12 May/ })
  await day.getByRole('button', { name: /^Add a stop to/ }).click()
  await page.keyboard.type('Lisbon Cathedral')
  await page.getByRole('button', { name: 'Lisbon Cathedral Lisbon, Portugal' }).click()
  const stop = day.locator('.stop', { hasText: 'Lisbon Cathedral' })
  await expect(stop).toBeVisible()

  await day.getByRole('button', { name: 'Edit', exact: true }).click()
  const form = page.getByRole('dialog', { name: 'Edit stop' })
  await expect(form.getByText(/^About 16:\d\d: Praça do Comércio until about 16:\d\d and \d+ min on the way/)).toBeVisible()
  await form.getByLabel('Visit length, minutes').fill('45')
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/overlap-form.png` })
  await form.getByRole('button', { name: /^Use 16:/ }).click()
  await form.getByRole('button', { name: 'Save stop' }).click()
  await expect(stop.locator('time')).toHaveText(/^16:/)
  await expect(day.locator('.stop-warning')).toHaveCount(0)
  await page.getByRole('button', { name: 'Calendar', exact: true }).click()
  await expect(page.locator('.week-entry', { hasText: 'Lisbon Cathedral' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Stops that overlap' })).toHaveCount(0)
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/overlap-none.png` })
  await page.getByRole('button', { name: 'Back to the plan' }).click()

  // Your own choice is kept, with a warning.
  await stop.click()
  await day.getByLabel('Arrive at Lisbon Cathedral').fill('13:50')
  await page.keyboard.press('Enter')
  await expect(stop.locator('time')).toHaveText('13:50')
  await expect(day.locator('.stop-warning')).toHaveText('Overlaps Lunch in Alfama, about 13:30 to 14:30')
  await expect(day.getByRole('button', { name: /^Go at 16:/ })).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/overlap-plan.png` })

  await page.getByRole('button', { name: 'Plan my days' }).click()
  await expect(page.getByText('Overlaps Lunch in Alfama. Change its time in the plan.')).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/overlap-days.png` })
  await page.getByRole('button', { name: 'Cancel' }).click()

  await page.getByRole('button', { name: 'Calendar', exact: true }).click()
  const warning = page.getByRole('list', { name: 'Stops that overlap' }).getByRole('button')
  await expect(warning).toHaveText('12 May, Lisbon Cathedral: overlaps Lunch in Alfama, about 13:30 to 14:30')
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/overlap-calendar.png` })
  await page.setViewportSize({ width: 375, height: 760 })
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/overlap-phone.png` })
  await warning.click()
  await expect(stop).toHaveAttribute('aria-pressed', 'true')
})
