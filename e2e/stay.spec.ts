import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const day = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const shot = async (page: Page, name: string) => { if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/${name}.png` }) }

test.beforeEach(async ({ page }) => {
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [{
    properties: { osm_type: 'N', osm_id: 1, name: 'Hotel Avenida', city: 'Lisbon', country: 'Portugal', osm_key: 'tourism', osm_value: 'hotel' },
    geometry: { coordinates: [-9.142, 38.716] },
  }] } }))
})

test('a hotel added to a day asks for its nights, and stays a stop until it has them', async ({ page }) => {
  await page.goto('/example')
  const search = page.getByRole('searchbox', { name: 'Add a place or an idea' })
  await search.fill('avenida')
  await page.getByLabel('Add to').selectOption({ label: 'Thursday 13 May' })
  await page.getByRole('search').getByRole('button', { name: /^Hotel Avenida/ }).click()
  const form = page.getByRole('dialog', { name: 'New stay' })
  await expect(form.getByLabel('Hotel or place')).toHaveValue('Hotel Avenida')
  await expect(form.getByRole('group', { name: 'Check in' }).getByLabel('Date')).toHaveValue('2027-05-13')
  await expect(form.getByRole('group', { name: 'Check out' }).getByLabel('Date')).toHaveValue('2027-05-14')
  await form.getByRole('button', { name: 'Cancel' }).click()

  const thursday = day(page, 'Thursday 13 May')
  await expect(thursday.getByText('Sleeping here?')).toBeVisible()
  await shot(page, 'stay-stop')
  await thursday.getByRole('button', { name: 'Choose the nights' }).click()
  await form.getByRole('group', { name: 'Check out' }).getByLabel('Date').fill('2027-05-15')
  await form.getByRole('button', { name: 'Save stay' }).click()
  await expect(thursday.getByRole('button', { name: /Check in Hotel Avenida/ })).toBeVisible()
  await expect(day(page, 'Saturday 15 May').getByRole('button', { name: /Check out Hotel Avenida/ })).toBeVisible()
  await expect(page.locator('.stop-title', { hasText: 'Hotel Avenida' })).toHaveCount(0)
  await shot(page, 'stay-done')

  // Among the ideas it is only a possibility.
  await search.fill('avenida')
  await page.getByLabel('Add to').selectOption({ label: 'Ideas' })
  await page.getByRole('search').getByRole('button', { name: /^Hotel Avenida/ }).click()
  await expect(page.locator('.stop-title', { hasText: 'Hotel Avenida' })).toHaveCount(1)
  await expect(form).toHaveCount(0)
})

test('changing a stop to a place to stay keeps what was written and paid', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Lisbon')
  await page.getByLabel('First day').fill('2027-05-12')
  await page.getByLabel('Last day').fill('2027-05-15')
  await page.getByRole('button', { name: 'Create trip' }).click()
  await page.getByRole('button', { name: 'Add a stop to Wednesday 12 May' }).click()
  await page.getByRole('searchbox', { name: 'Add a place or an idea' }).fill('Breeze')
  await page.getByRole('button', { name: /without a location/ }).click()
  const wednesday = day(page, 'Wednesday 12 May')
  await wednesday.getByRole('button', { name: 'Edit' }).click()
  await page.getByLabel(/cost/i).fill('100')
  await page.getByRole('button', { name: 'Save stop' }).click()
  await page.getByRole('link', { name: 'Budget' }).click()
  await page.getByRole('button', { name: 'Record Breeze as paid' }).click()
  await page.getByLabel('Amount (EUR)').fill('30')
  await page.getByRole('button', { name: 'Save expense' }).click()
  await expect(page.getByText('€70 left of €100')).toBeVisible()

  await page.getByRole('link', { name: 'Plan', exact: true }).click()
  await wednesday.getByRole('button', { name: /Breeze/ }).first().click()
  await wednesday.getByRole('button', { name: 'Edit' }).click()
  const stop = page.getByRole('dialog', { name: 'Edit stop' })
  await stop.getByLabel('Kind').selectOption({ label: 'Place to stay' })
  await expect(stop.getByLabel('Visit length, minutes')).toHaveCount(0)
  await stop.getByLabel('Notes').fill('Ask for a sea view')
  await shot(page, 'stay-kind')
  await stop.getByRole('button', { name: 'Choose the nights' }).click()
  const form = page.getByRole('dialog', { name: 'New stay' })
  await expect(form.getByLabel(/Cost/)).toHaveValue('100')
  await expect(form.getByLabel('Notes')).toHaveValue('Ask for a sea view')
  await shot(page, 'stay-form')

  // When the payment cannot move along, nothing changes and it can be tried again.
  await page.route('**/rpc/save_expense', (route) => route.abort())
  await form.getByRole('button', { name: 'Save stay' }).click()
  await expect(form.getByRole('alert')).toContainText('not saved')
  await page.unroute('**/rpc/save_expense')
  await form.getByRole('button', { name: 'Save stay' }).click()
  await expect(wednesday.getByRole('button', { name: /Check in Breeze/ })).toBeVisible()
  await expect(page.locator('.stop-title', { hasText: 'Breeze' })).toHaveCount(0)
  await page.reload()
  await expect(wednesday.getByRole('button', { name: /Check in Breeze/ })).toBeVisible()
  await expect(page.locator('.stop-title', { hasText: 'Breeze' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Budget' }).click()
  await expect(page.getByText('€70 left of €100')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Totals' })).toContainText('€70 more is planned.')
})
