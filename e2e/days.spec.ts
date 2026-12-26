import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const day = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const strip = (page: Page) => page.getByRole('navigation', { name: 'Days' })
const shot = (page: Page, name: string) => (process.env.SHOT ? page.screenshot({ path: `${process.env.SHOT}/${name}.png` }) : null)

test('days are added anywhere, undone, and reached with one press', async ({ page }) => {
  await page.goto('/example')
  await expect(day(page, 'Friday 14 May').locator('.stop-title').first()).toBeVisible()
  await expect(strip(page)).toHaveCount(0)
  const stops = (name: string) => day(page, name).locator('.stop-title').allInnerTexts()
  const [thursday, friday] = [await stops('Thursday 13 May'), await stops('Friday 14 May')]
  expect(friday.length).toBeGreaterThan(0)

  // In the middle: later stops come a day later, bookings stay.
  await page.getByRole('button', { name: 'Add a day next to Thursday 13 May' }).click()
  await shot(page, 'day-menu')
  await page.getByRole('button', { name: 'Add a day after' }).click()
  await expect(page.getByText(/Added Friday 14 May\. .* so check/)).toBeVisible()
  await expect(day(page, 'Friday 14 May').getByText('Nothing planned yet')).toBeInViewport()
  expect(await stops('Thursday 13 May')).toEqual(thursday)
  expect(await stops('Saturday 15 May')).toEqual(friday)
  await expect(day(page, 'Sunday 16 May')).toBeVisible()
  await shot(page, 'day-added')

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(day(page, 'Sunday 16 May')).toHaveCount(0)
  expect(await stops('Friday 14 May')).toEqual(friday)

  // At the start the trip begins earlier, and at the end it is one press.
  await page.getByRole('button', { name: 'Add a day next to Wednesday 12 May' }).click()
  await page.getByRole('button', { name: 'Add a day before' }).click()
  await expect(page.getByText('Added Tuesday 11 May.', { exact: true })).toBeVisible()
  expect(await stops('Thursday 13 May')).toEqual(thursday)
  await page.getByRole('button', { name: 'Add a day', exact: true }).click()
  await expect(day(page, 'Sunday 16 May')).toBeInViewport()

  // A long trip has a row of days.
  await strip(page).getByRole('button', { name: 'Tue 11 May' }).click()
  await expect(day(page, 'Tuesday 11 May').getByRole('heading')).toBeInViewport()
  await expect(day(page, 'Sunday 16 May').getByRole('heading')).not.toBeInViewport()
  await strip(page).getByRole('button', { name: 'Sun 16 May' }).click()
  await expect(day(page, 'Sunday 16 May').getByRole('heading')).toBeInViewport()
  await expect(strip(page).getByRole('button', { name: 'Sun 16 May' })).toHaveAttribute('aria-current', 'true')
  await strip(page).getByRole('button', { name: 'Thu 13 May' }).click()
  await shot(page, 'day-strip')
  await page.getByRole('button', { name: 'Add a day next to Thursday 13 May' }).click()
  expect((await new AxeBuilder({ page }).include('.plan-panel').analyze()).violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([])
  await page.keyboard.press('Escape')
  // The row says where you are while you scroll.
  await page.locator('.plan-panel').evaluate((e) => e.scrollTo(0, 0))
  await expect(strip(page).getByRole('button', { name: 'Tue 11 May' })).toHaveAttribute('aria-current', 'true')

  await page.setViewportSize({ width: 375, height: 812 })
  await strip(page).getByRole('button', { name: 'Fri 14 May' }).click()
  const box = await day(page, 'Friday 14 May').getByRole('heading').boundingBox()
  const row = await strip(page).boundingBox()
  expect(box!.y).toBeGreaterThanOrEqual(row!.y + row!.height)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  await shot(page, 'day-strip-phone')
})

test('an added day is saved, and a failed one is taken back', async ({ page }) => {
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [] } }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Lisbon')
  await page.getByLabel('First day').fill('2027-05-12')
  await page.getByLabel('Last day').fill('2027-05-13')
  await page.getByRole('button', { name: 'Create trip' }).click()
  await day(page, 'Thursday 13 May').getByRole('button', { name: /^Add a stop/ }).click()
  await page.getByRole('searchbox', { name: 'Add a place or an idea' }).fill('Castle')
  await page.getByRole('button', { name: /without a location/ }).click()
  await expect(day(page, 'Thursday 13 May').getByText('Castle')).toBeVisible()

  const saved = page.waitForResponse((r) => r.url().includes('/rpc/insert_day'))
  await page.getByRole('button', { name: 'Add a day next to Wednesday 12 May' }).click()
  await page.getByRole('button', { name: 'Add a day after' }).click()
  expect((await saved).ok()).toBe(true)
  await page.reload()
  await expect(day(page, 'Friday 14 May').getByText('Castle')).toBeVisible()
  await expect(day(page, 'Thursday 13 May').getByText('Nothing planned yet')).toBeVisible()

  await page.route('**/rpc/insert_day', (route) => route.fulfill({ status: 500, json: { message: 'no' } }))
  await page.getByRole('button', { name: 'Add a day', exact: true }).click()
  await expect(page.getByText('That change was not saved, so it was undone.')).toBeVisible()
  await expect(day(page, 'Saturday 15 May')).toHaveCount(0)
  await expect(page.getByText('Added Saturday 15 May')).toHaveCount(0)
  await expect(day(page, 'Friday 14 May').getByText('Castle')).toBeVisible()
})

test('on a phone the days begin high up, and the search opens over them', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/example')
  const first = page.getByRole('region', { name: 'Wednesday 12 May' }).getByRole('heading')
  const top = (await first.boundingBox())!.y
  expect(top).toBeLessThan(270)
  const search = page.getByRole('searchbox', { name: 'Add a place or an idea' })
  await expect(page.getByLabel('Add to')).toBeHidden()
  await search.click()
  await expect(page.getByLabel('Add to')).toBeVisible()
  // Nothing moves under the finger.
  expect((await first.boundingBox())!.y).toBe(top)
  expect((await new AxeBuilder({ page }).include('.plan-panel').analyze()).violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([])
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/top-search.png` })
  await page.getByRole('heading', { name: 'Lisbon in May' }).click()
  await expect(page.getByLabel('Add to')).toBeHidden()

  await page.route(/photon/, (route) => route.abort())
  await search.fill('Fado night')
  await page.getByLabel('Add to').selectOption('Friday 14 May')
  await page.getByRole('button', { name: 'Add “Fado night” without a location' }).click()
  await expect(page.getByRole('region', { name: 'Friday 14 May' }).getByText('Fado night')).toBeVisible()
  await expect(page.getByLabel('Add to')).toBeHidden()
})
