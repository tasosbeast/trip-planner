import { expect, test, type Page } from '@playwright/test'

const day = (page: Page) => page.getByRole('region', { name: /Thursday 13 May/ })
const stop = (page: Page, name: string) => day(page).locator('.stop', { hasText: name })
const form = (page: Page) => page.getByRole('dialog', { name: 'Edit stop' })

async function edit(page: Page, name: string) {
  if ((await stop(page, name).getAttribute('aria-pressed')) !== 'true') await stop(page, name).click()
  await day(page).getByRole('button', { name: 'Edit', exact: true }).click()
}

test('a stop cannot start before you have finished the one before it and got there', async ({ page }) => {
  // The walk takes 15 minutes.
  await page.route('https://routing.openstreetmap.de/**', (route) => route.fulfill({ json: {
    code: 'Ok', waypoints: [{ distance: 1 }, { distance: 1 }], routes: [{ distance: 1000, duration: 900, geometry: { coordinates: [[-9.2068, 38.6979], [-9.2033, 38.6975]] } }],
  } }))
  await page.goto('/example')
  await expect(day(page).getByRole('button', { name: /ways to get to Pastéis de Belém/ })).toHaveText('15 min', { timeout: 15_000 })

  await edit(page, 'Jerónimos Monastery')
  await form(page).getByLabel('Time').fill('11:00')
  await form(page).getByLabel('Visit length, minutes').fill('60')
  await form(page).getByRole('button', { name: 'Save stop' }).click()

  await edit(page, 'Pastéis de Belém')
  await expect(form(page).getByText('From 12:15: 60 min at Jerónimos Monastery and 15 min on the way.')).toBeVisible()
  await form(page).getByLabel('Time').fill('11:30')
  await form(page).getByRole('button', { name: 'Save stop' }).click()
  await expect(form(page).getByRole('alert')).toHaveText('You can be here at 12:15 at the earliest. Choose that or later.')
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/soon-form.png` })
  await form(page).getByRole('button', { name: 'Use 12:15' }).click()
  await form(page).getByRole('button', { name: 'Save stop' }).click()
  await expect(form(page)).toHaveCount(0)
  await expect(stop(page, 'Pastéis de Belém').locator('time')).toHaveText('12:15')

  // Staying longer does not move the next stop, but says that it no longer works.
  await edit(page, 'Jerónimos Monastery')
  await form(page).getByLabel('Visit length, minutes').fill('90')
  await form(page).getByRole('button', { name: 'Save stop' }).click()
  await expect(stop(page, 'Pastéis de Belém')).toContainText('You can be here at 12:45: 90 min at Jerónimos Monastery and 15 min on the way')
  await stop(page, 'Pastéis de Belém').click()
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/soon-day.png` })
  await day(page).getByRole('button', { name: 'Go at 12:45' }).click()
  await expect(stop(page, 'Pastéis de Belém').locator('time')).toHaveText('12:45')
  await expect(stop(page, 'Pastéis de Belém').locator('.stop-warning')).toHaveCount(0)
})
