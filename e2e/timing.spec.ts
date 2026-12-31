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
  await expect(day(page).getByRole('button', { name: /ways to get to Pastéis de Belém/ })).toHaveText('about 15 min', { timeout: 15_000 })

  await edit(page, 'Jerónimos Monastery')
  await form(page).getByLabel('Time').fill('11:00')
  await form(page).getByLabel('Visit length, minutes').fill('60')
  await form(page).getByRole('button', { name: 'Save stop' }).click()

  await edit(page, 'Pastéis de Belém')
  await expect(form(page).getByText('From 12:15: 1 h at Jerónimos Monastery and 15 min on the way.')).toBeVisible()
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
  await expect(stop(page, 'Pastéis de Belém')).toContainText('You can be here at 12:45: 1 h 30 min at Jerónimos Monastery and 15 min on the way')
  await stop(page, 'Pastéis de Belém').click()
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/soon-day.png` })
  await day(page).getByRole('button', { name: 'Go at 12:45' }).click()
  await expect(stop(page, 'Pastéis de Belém').locator('time')).toHaveText('12:45')
  await expect(stop(page, 'Pastéis de Belém').locator('.stop-warning')).toHaveCount(0)
})

test('time and visit length change right on the stop', async ({ page }) => {
  await page.goto('/example')
  const time = (name: string) => day(page).getByLabel(`Arrive at ${name}`)
  // Pressing the time opens the stop with the field ready.
  await stop(page, 'Jerónimos Monastery').locator('time').click()
  await expect(time('Jerónimos Monastery')).toBeFocused()
  await time('Jerónimos Monastery').fill('11:00')
  await page.keyboard.press('Enter')
  await expect(stop(page, 'Jerónimos Monastery').locator('time')).toHaveText('11:00')
  await day(page).getByLabel('Stay at Jerónimos Monastery').selectOption('2 h')
  await expect(stop(page, 'Jerónimos Monastery').locator('.stop-stay')).toHaveText('2 h')

  await stop(page, 'Pastéis de Belém').locator('.stop-title').click()
  await time('Pastéis de Belém').fill('11:30')
  // Saved, or here refused, after a pause, as on a phone that stays in the field.
  await expect(day(page).getByRole('alert')).toContainText(/^Not saved\. You can be here at 13:\d\d: 2 h at Jerónimos Monastery and/)
  await expect(stop(page, 'Pastéis de Belém').locator('time')).toHaveCount(0)
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/when-refused.png` })
  await day(page).getByRole('alert').getByRole('button', { name: /^Use 13:/ }).click()
  await expect(stop(page, 'Pastéis de Belém').locator('time')).toHaveText(/^13:/)
  await expect(day(page).getByRole('alert')).toHaveCount(0)
  await time('Pastéis de Belém').fill('')
  await time('Pastéis de Belém').blur()
  await expect(stop(page, 'Pastéis de Belém').locator('time')).toHaveCount(0)

  const more = day(page).getByRole('button', { name: 'More for Pastéis de Belém' })
  await more.click()
  await expect(day(page).getByRole('button', { name: 'Remove' })).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/when-menu.png` })
  await page.keyboard.press('Escape')
  await expect(more).toBeFocused()
  await expect(day(page).getByRole('button', { name: 'Remove' })).toHaveCount(0)
})

test('the stop fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/example')
  await stop(page, 'Pastéis de Belém').click()
  await day(page).getByRole('button', { name: /^More for/ }).click()
  const box = await day(page).locator('.stop-menu-list').boundingBox()
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(360)
  expect(await page.evaluate(() => document.querySelector('.plan-panel')!.scrollWidth)).toBeLessThanOrEqual(360)
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/when-phone.png` })
})

test('a time is written as 24 hours, on any device', async ({ page }) => {
  await page.goto('/example')
  await stop(page, 'Jerónimos Monastery').locator('time').click()
  const time = day(page).getByLabel('Arrive at Jerónimos Monastery')
  // A phone shows only digits. What was there is replaced.
  await page.keyboard.type('1615')
  await page.keyboard.press('Tab')
  await expect(time).toHaveValue('16:15')
  await expect(stop(page, 'Jerónimos Monastery').locator('time')).toHaveText('16:15')
  await time.fill('9')
  await time.blur()
  await expect(stop(page, 'Jerónimos Monastery').locator('time')).toHaveText('09:00')
  // What is not a time changes nothing.
  await time.fill('27:80')
  await time.blur()
  await expect(time).toHaveValue('09:00')

  await day(page).getByRole('button', { name: 'Edit', exact: true }).click()
  // Enter also counts what was not finished.
  await form(page).getByLabel('Time').fill('930')
  await page.keyboard.press('Enter')
  await expect(stop(page, 'Jerónimos Monastery').locator('time')).toHaveText('09:30')
})
