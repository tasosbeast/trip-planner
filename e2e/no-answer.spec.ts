import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const day = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const chooser = (page: Page) => page.getByRole('dialog', { name: 'Ways to get there' })
const compare = (page: Page) => day(page, 'Thursday 13 May').getByRole('button', { name: /ways to get to Belém Tower/ }).click()
const shot = async (page: Page, name: string) => { if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/no-answer-${name}.png` }) }

test.beforeEach(async ({ page }) => {
  await page.route(/openfreemap|routing\.openstreetmap\.de|overpass|nominatim|open-meteo|photon/, (route) => route.abort())
})

test('says that timetables need a connection, and shows them once there is one', async ({ page, context }) => {
  let asked = 0
  await page.route('https://api.transitous.org/**', (route) => { asked += 1; return route.fulfill({ json: { itineraries: [], direct: [] } }) })
  await page.goto('/example')
  await expect(day(page, 'Thursday 13 May')).toBeVisible()
  await context.setOffline(true)
  await compare(page)
  await expect(chooser(page).getByText('Timetables need a connection. They appear here once you are online.')).toBeVisible()
  await shot(page, 'offline')
  const before = asked
  await context.setOffline(false)
  await expect(chooser(page).getByText('No timetables found for this journey.')).toBeVisible()
  expect(asked).toBeGreaterThan(before)
  await expect(chooser(page).getByText(/need a connection/)).toHaveCount(0)
})

test('timetables that do not answer can be asked again', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 })
  let broken = true
  let asked = 0
  await page.route('https://api.transitous.org/**', (route) => (++asked, broken ? route.fulfill({ status: 503, body: '' }) : route.fulfill({ json: { itineraries: [], direct: [] } })))
  await page.goto('/example')
  await compare(page)
  const again = chooser(page).getByRole('button', { name: 'Try again' })
  await expect(chooser(page).getByText('The timetables are not answering.')).toBeVisible()
  await shot(page, 'failed')
  expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations.map((v) => v.id)).toEqual([])
  const before = asked
  await again.click()
  await expect.poll(() => asked).toBe(before + 1)
  await expect(chooser(page).getByText('The timetables are not answering.')).toBeVisible()
  broken = false
  await again.click()
  await expect(chooser(page).getByText('No timetables found for this journey.')).toBeVisible()
  await expect(again).toHaveCount(0)
})

test('nearby food and pasted links say that they need a connection', async ({ page, context }) => {
  await page.goto('/example')
  await expect(day(page, 'Friday 14 May')).toBeVisible()
  await context.setOffline(true)
  await day(page, 'Friday 14 May').getByRole('button', { name: 'Find a place for lunch' }).click()
  await expect(page.getByText('Nearby places need a connection. You can type a name below.')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await page.getByRole('searchbox', { name: 'Add a place or an idea' }).fill('https://maps.app.goo.gl/uMZJZxdWNGg1Ci7f7')
  await expect(page.getByText('Opening a link needs a connection. You can type the name of the place.')).toBeVisible()
})

test('nearby food that did not load can be asked for again', async ({ page }) => {
  let broken = true
  await page.route('https://photon.komoot.io/reverse**', (route) => (broken ? route.abort() : route.fulfill({ json: { features: [
    { properties: { osm_type: 'N', osm_id: 2, name: 'Corner Tavern', city: 'Lisbon', osm_key: 'amenity', osm_value: 'restaurant' }, geometry: { coordinates: [-9.1364, 38.708] } },
  ] } })))
  await page.goto('/example')
  await day(page, 'Wednesday 12 May').getByRole('button', { name: 'Find a place for dinner' }).click()
  const again = page.getByRole('dialog').getByRole('button', { name: 'Try again' })
  await expect(again).toBeVisible()
  broken = false
  await again.click()
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Corner Tavern/ })).toBeVisible()
})
