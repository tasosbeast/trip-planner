import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const signUp = async (page: Page, name: string) => {
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
}
const newTrip = async (page: Page, budget: string) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await signUp(page, 'Anna')
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Lisbon')
  await page.getByLabel('First day').fill('2027-05-12')
  await page.getByLabel('Last day').fill('2027-05-13')
  await page.getByLabel('Budget (optional)').fill(budget)
  await page.getByRole('button', { name: 'Create trip' }).click()
}
const addExpense = async (page: Page, what: string, amount: string) => {
  await page.getByRole('button', { name: 'Add expense' }).click()
  await page.getByLabel('What was it for').fill(what)
  await page.getByLabel('Amount (EUR)').fill(amount)
}

test('two people share costs, see the same balance live, and settle up', async ({ page: anna, browser }) => {
  const ben = await (await browser.newContext()).newPage()
  await newTrip(anna, '500')
  await anna.getByRole('button', { name: 'More about this trip' }).click()
  await anna.getByRole('button', { name: 'People', exact: true }).click()
  await anna.getByRole('button', { name: 'Create invite link' }).click()
  await ben.goto(await anna.getByLabel('Invite link').inputValue())
  await signUp(ben, 'Ben')
  await ben.getByRole('button', { name: 'Join trip' }).click()
  await ben.getByRole('link', { name: 'Budget' }).click()
  await expect(anna.getByRole('dialog').getByText('Ben')).toBeVisible()
  await anna.getByRole('button', { name: 'Close' }).click()
  await anna.getByRole('link', { name: 'Budget' }).click()

  // 25.01 does not split evenly: the shares still add up.
  await addExpense(anna, 'Dinner', '25.01')
  await anna.getByRole('button', { name: 'Save expense' }).click()
  await expect(anna.getByText(/^You get back €12\.5\d?0?\.$/)).toBeVisible()
  await expect(ben.getByText(/^You owe €12\.5\d?0?\.$/)).toBeVisible()
  await expect(ben.getByRole('button', { name: /Dinner/ })).toContainText('Anna paid')

  await addExpense(ben, 'Museum', '30')
  await ben.getByRole('button', { name: 'By amount' }).click()
  await ben.getByLabel('Share of Anna').fill('20')
  await expect(ben.getByText('€5 too much')).toBeVisible()
  await ben.getByRole('button', { name: 'Save expense' }).click()
  await expect(ben.getByText('The shares must add up to the amount.')).toBeVisible()
  await ben.getByLabel('Share of Ben').fill('10')
  await ben.getByRole('button', { name: 'Save expense' }).click()
  await expect(anna.getByText(/^You owe €7\.\d+\.$/)).toBeVisible()
  await expect(ben.getByText(/^You get back €7\.\d+\.$/)).toBeVisible()

  await anna.getByRole('button', { name: 'Paid', exact: true }).click()
  await anna.getByRole('button', { name: 'Save payment' }).click()
  for (const page of [anna, ben]) await expect(page.getByText('You are all settled up.')).toBeVisible()

  // Reopening an expense keeps its own split. Deleting can be undone.
  await ben.getByRole('button', { name: /Museum/ }).click()
  await expect(ben.getByLabel('Share of Anna')).toHaveValue('20')
  await ben.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(anna.getByRole('button', { name: /Museum/ })).toHaveCount(0)
  await ben.getByRole('button', { name: 'Undo' }).click()
  await expect(anna.getByRole('button', { name: /Museum/ })).toBeVisible()
  await expect(anna.getByText('You are all settled up.')).toBeVisible()
})

test('a planned cost becomes an expense, and a failed save says so', async ({ page }) => {
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [] } }))
  await newTrip(page, '100')
  await page.getByRole('button', { name: 'Add a stop to Wednesday 12 May' }).click()
  await page.getByRole('searchbox', { name: 'Add a place or an idea' }).fill('Castle')
  await page.getByRole('button', { name: /without a location/ }).click()
  await page.getByRole('region', { name: 'Wednesday 12 May' }).getByRole('button', { name: 'Edit' }).click()
  await page.getByLabel(/cost/i).fill('15')
  await page.getByRole('button', { name: 'Save stop' }).click()
  await page.getByRole('link', { name: 'Budget' }).click()
  const totals = page.getByRole('region', { name: 'Totals' })
  await expect(totals).toContainText('€0 spent of €100')
  await expect(totals).toContainText('€15 more is planned. €85 is left after that.')
  await expect(page.getByText('Who owes whom')).toHaveCount(0)

  await page.getByRole('button', { name: 'Record Castle as paid' }).click()
  await page.getByLabel('Amount (EUR)').fill('130')
  await page.route('**/rpc/save_expense', (route) => route.abort())
  await page.getByRole('button', { name: 'Save expense' }).click()
  await expect(page.getByText('It was not saved.')).toBeVisible()
  await page.unroute('**/rpc/save_expense')
  await page.getByRole('button', { name: 'Save expense' }).click()
  await expect(totals).toContainText('€130 spent of €100')
  await expect(totals).toContainText('€30 over budget.')
  await expect(page.getByText('Planned, not paid yet')).toHaveCount(0)
  await page.reload()
  await expect(totals).toContainText('€130 spent of €100')
})

test('the budget is set, changed and removed on its own page', async ({ page }) => {
  await newTrip(page, '')
  await page.getByRole('link', { name: 'Budget' }).click()
  const totals = page.getByRole('region', { name: 'Totals' })
  const field = page.getByLabel('Set a budget to see what is left, EUR')
  await field.fill('a lot')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Write the budget as a plain amount, like 1200.')).toBeVisible()
  await page.route('**/rest/v1/trips*', (route) => (route.request().method() === 'PATCH' ? route.abort() : route.fallback()))
  await field.fill('800')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('The budget was not saved.')).toBeVisible()
  await page.unroute('**/rest/v1/trips*')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(totals).toContainText('€0 spent of €800')
  await expect(totals).toContainText('€800 is left.')

  await page.getByRole('button', { name: 'Change the budget' }).click()
  await page.getByLabel('Budget for the whole trip, EUR').fill('950,50')
  await page.keyboard.press('Enter')
  await expect(totals).toContainText('€950.5')
  await page.reload()
  await expect(totals).toContainText('€950.5')
  await page.getByRole('button', { name: 'Change the budget' }).click()
  await page.getByLabel('Budget for the whole trip, EUR').fill('')
  await page.keyboard.press('Enter')
  await expect(field).toBeVisible()
})

test('every screen of a trip has the same bar, in the same place', async ({ page }) => {
  await newTrip(page, '')
  const bar = page.getByRole('navigation', { name: 'Trip' })
  await expect(bar).toBeVisible()
  const before = await bar.boundingBox()
  for (const name of ['Budget', 'Packing', 'Calendar', 'Plan']) {
    await bar.getByRole('link', { name }).click()
    await expect(bar.getByText(name, { exact: true })).toHaveAttribute(name === 'Plan' ? 'aria-pressed' : 'aria-current', name === 'Plan' ? 'true' : 'page')
    expect(await bar.boundingBox()).toEqual(before)
    await expect(bar.locator(':visible')).not.toHaveCount(0)
    // The page begins below it.
    const top = (await page.getByRole('heading', { level: 1 }).boundingBox())!.y
    expect(top).toBeGreaterThan(before!.height)
  }
  await page.setViewportSize({ width: 768, height: 800 })
  expect(await bar.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  await bar.getByRole('link', { name: 'Your trips' }).click()
  await expect(page.getByRole('heading', { name: 'Your trips' })).toBeVisible()
})
