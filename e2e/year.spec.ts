import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const holiday = (date: string, name: string) => ({ date, name, countryCode: 'GR', nationalHoliday: true, subdivisionCodes: null, holidayTypes: ['Public'] })
const start = async (page: Page) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  // Thursday to Tuesday.
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('New Year in Vienna')
  await page.getByLabel('First day').fill('2026-12-31')
  await page.getByLabel('Last day').fill('2027-01-05')
  await page.getByRole('button', { name: 'Create trip' }).click()
  await page.getByRole('link', { name: 'Your trips' }).click()
  await page.getByRole('link', { name: 'Year', exact: true }).click()
}

test('a trip over New Year, holidays and leave add up in both years', async ({ page }) => {
  const asked: string[] = []
  await page.route('https://date.nager.at/**', (route) => {
    const url = route.request().url()
    asked.push(url)
    if (url.endsWith('/AvailableCountries')) return route.fulfill({ json: [{ countryCode: 'GR', name: 'Greece' }] })
    return route.fulfill({ json: url.endsWith('/2027') ? [holiday('2027-01-01', "New Year's Day"), holiday('2027-03-25', 'Independence Day')] : [] })
  })
  await start(page)
  await page.goto('/year/2027')
  const trips = page.getByRole('region', { name: 'Trips' })
  await expect(trips).toContainText('4 days without leave')
  await page.getByLabel('Public holidays of').selectOption('GR')
  await expect(trips).toContainText('3 days without leave')
  await expect(page.getByRole('button', { name: "Friday 1 January, New Year in Vienna, New Year's Day" })).toBeVisible()
  expect(asked.every((url) => /\/(AvailableCountries|Holidays\/GR\/20\d\d)$/.test(url))).toBe(true)

  await page.getByLabel('Leave days a year').fill('25')
  await page.getByLabel('Leave days a year').press('Enter')
  await expect(page.getByText('0 of 25 used.')).toBeVisible()
  await trips.getByRole('button', { name: 'Mark leave for New Year in Vienna' }).click()
  await expect(trips).toContainText('leave covered')
  await expect(page.getByText('2 of 25 used.')).toBeVisible()

  // Full, half, none. The arrow keys move between days.
  const monday = page.getByRole('button', { name: /^Monday 11 January/ })
  await monday.click()
  await monday.click()
  await expect(monday).toHaveAccessibleName(/half a day of leave/)
  await expect(page.getByText('2.5 of 25 used.')).toBeVisible()
  await monday.press('ArrowDown')
  await expect(page.getByRole('button', { name: /^Monday 18 January/ })).toBeFocused()
  await page.waitForTimeout(500)
  await page.reload()
  await expect(page.getByText('2.5 of 25 used.')).toBeVisible()

  // The 31st belongs to the year before.
  await page.getByRole('link', { name: '2026', exact: true }).click()
  await expect(page.getByText('leave day', { exact: false }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Thursday 31 December, New Year in Vienna, leave' })).toBeVisible()
  await expect(trips).toContainText('leave covered')
  await page.goto('/year/2028')
  await expect(page.getByText('Same as 2027')).toBeVisible()
  await expect(page.getByText('No trips in 2028 yet.')).toBeVisible()
})

test('the year still works when holidays do not load, and undoes what is not saved', async ({ page }) => {
  await page.route('https://date.nager.at/**', (route) => route.abort())
  await start(page)
  await page.goto('/year/2027')
  await expect(page.getByText('Public holidays are not loading, so they are not counted.')).toBeVisible({ timeout: 15_000 })
  await page.route('**/rest/v1/leave_days*', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()))
  const monday = page.getByRole('button', { name: /^Monday 11 January/ })
  await monday.click()
  await expect(page.getByText('That change was not saved')).toBeVisible()
  await expect(monday).toHaveAttribute('aria-pressed', 'false')
  await page.getByLabel('Leave days a year').fill('lots')
  await page.getByLabel('Leave days a year').press('Enter')
  await expect(page.getByText('Write it like 25 or 22.5.')).toBeVisible()
})
