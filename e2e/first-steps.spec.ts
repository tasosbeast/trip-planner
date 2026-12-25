import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const steps = (page: Page) => page.locator('.first-steps')
const shot = async (page: Page, name: string) => { if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/first-${name}.png` }) }

async function newTrip(page: Page) {
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [] } }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Nora')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('First trip')
  await page.getByLabel('First day').fill('2027-05-12')
  await page.getByLabel('Last day').fill('2027-05-15')
  await page.getByRole('button', { name: 'Create trip' }).click()
  await expect(steps(page).getByRole('heading', { name: 'Begin your trip' })).toBeVisible()
}

test('a new trip begins with three steps that tick themselves off', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await newTrip(page)
  await shot(page, 'phone')
  expect((await new AxeBuilder({ page }).include('.first-steps').analyze()).violations.map((v) => v.id)).toEqual([])

  await steps(page).getByRole('button', { name: /^What you want to see/ }).click()
  const search = page.getByRole('searchbox', { name: 'Add a place or an idea' })
  await expect(search).toBeFocused()
  for (const [i, place] of ['Castle', 'Old town', 'Market'].entries()) {
    await search.fill(place)
    await page.getByRole('button', { name: /without a location/ }).click()
    if (i === 0) await expect(steps(page).getByText('1 of 3 places')).toBeVisible()
  }
  await expect(steps(page).getByRole('button', { name: /^Done What you want to see/ })).toBeVisible()

  await steps(page).getByRole('button', { name: /^Where you sleep/ }).click()
  await page.getByRole('dialog').getByLabel('Hotel or place').fill('Guesthouse')
  await page.getByRole('dialog').getByRole('button', { name: /^Save/ }).click()
  await expect(steps(page).getByRole('button', { name: /^Done Where you sleep/ })).toBeVisible()
  await shot(page, 'phone-two-done')

  await steps(page).getByRole('button', { name: /^How you get there/ }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  await expect(steps(page).getByRole('button', { name: /^How you get there/ })).toBeFocused()

  await steps(page).getByRole('button', { name: /^How you get there/ }).click()
  await page.getByRole('dialog').getByLabel('Kind').selectOption('bus')
  await page.getByRole('dialog').getByLabel('Name or number').fill('Night bus')
  await page.getByRole('dialog').getByLabel('From').fill('Porto')
  await page.getByRole('dialog').getByLabel('To', { exact: true }).fill('Lisbon')
  await page.getByRole('dialog').getByRole('button', { name: /^Save/ }).click()
  await expect(steps(page).getByRole('heading', { name: 'Ready for your days' })).toBeVisible()
  await shot(page, 'phone-ready')
})

test('the steps can be hidden, and stay hidden', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await newTrip(page)
  await shot(page, 'computer')
  await page.getByRole('button', { name: 'Hide these steps' }).click()
  await expect(steps(page)).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'First trip' })).toBeVisible()
  await expect(steps(page)).toHaveCount(0)
})
