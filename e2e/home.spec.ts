import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const date = (days: number) => {
  const day = new Date()
  day.setDate(day.getDate() + days)
  return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}
async function newTrip(page: Page, name: string, from: number, to: number) {
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill(name)
  await page.getByLabel('First day').fill(date(from))
  await page.getByLabel('Last day').fill(date(to))
  await page.getByRole('button', { name: 'Create trip' }).click()
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
}

test('the front page counts down to the next trip, and shows the day of the one you are on', async ({ page }) => {
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [{
    type: 'Feature', geometry: { type: 'Point', coordinates: [-9.2159, 38.6916] },
    properties: { osm_type: 'W', osm_id: 1, name: 'Tower of Belém', city: 'Lisbon', country: 'Portugal', osm_key: 'tourism', osm_value: 'attraction' },
  }] } }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Where to first?' })).toBeVisible()

  await newTrip(page, 'Rome', -30, -27)
  await page.getByRole('link', { name: 'Your trips' }).click()
  await expect(page.getByRole('heading', { name: 'Where to next?' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Rome/ })).toContainText('4 days')

  await newTrip(page, 'Lisbon', 10, 12)
  await page.getByRole('searchbox', { name: 'Add a place or an idea' }).fill('belem')
  await page.getByRole('button', { name: /Tower of Belém/ }).first().click()
  await expect(page.locator('.stop-title')).toHaveText('Tower of Belém')
  await page.waitForTimeout(500)
  await page.getByRole('link', { name: 'Your trips' }).click()
  await expect(page.getByRole('heading', { name: '10 days to Lisbon' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Still missing' })).toContainText('2 nights have no place to stay')

  await newTrip(page, 'Athens', -1, 1)
  await page.getByRole('link', { name: 'Your trips' }).click()
  await expect(page.getByRole('region', { name: 'Athens' })).toContainText('Day 2 of 3')
  await expect(page.getByText('Nothing is planned for today.')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Still missing' })).toContainText('1 night has no place to stay')
  await expect(page.getByRole('heading', { name: 'Later' })).toBeVisible()
  await page.getByRole('link', { name: /Lisbon/ }).click()
  await expect(page.getByRole('heading', { name: 'Lisbon', level: 1 })).toBeVisible()
})

test('a long trip name gets smaller letters on the front page', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  // Each starts sooner than the one before, so it is the next trip.
  const names = ['Lisbon', 'Kenya-Tanzania-Zanzibar', 'Two weeks by train through Austria, Slovenia, Croatia and the islands with the whole family']
  const sizes: number[] = []
  for (const [i, name] of names.entries()) {
    await newTrip(page, name, 30 - i * 5, 32 - i * 5)
    await page.getByRole('link', { name: 'Your trips' }).click()
    const heading = page.getByRole('heading', { name: `${30 - i * 5} days to ${name}` })
    for (const [width, height] of [[1440, 900], [360, 640]] as const) {
      await page.setViewportSize({ width, height })
      await expect(heading).toBeVisible()
      sizes.push(await heading.evaluate((e) => parseFloat(getComputedStyle(e).fontSize)))
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      if (i < 2) await expect(page.getByRole('link', { name: `Open the trip: ${name}` })).toBeInViewport({ ratio: 1 })
      if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/name-${i}-${width}.png` })
    }
    await page.setViewportSize({ width: 1440, height: 900 })
  }
  const [wide, small, wideLong, smallLong, wideLongest, smallLongest] = sizes as [number, number, number, number, number, number]
  expect(wide > wideLong && wideLong > wideLongest).toBe(true)
  expect(small > smallLong && smallLong > smallLongest).toBe(true)
})
