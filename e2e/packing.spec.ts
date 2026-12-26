import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const shot = async (page: Page, name: string) => { if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/packing-${name}.png` }) }
const signUp = async (page: Page, name: string) => {
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
}
const openList = async (page: Page) => {
  // A phone has it in the menu, and a computer in the bar, never both.
  const more = page.getByRole('button', { name: 'More about this trip' })
  const [inMenu, inBar] = [page.getByRole('link', { name: 'Packing list' }), page.getByRole('navigation', { name: 'Trip' }).getByRole('link', { name: 'Packing' })]
  await more.click()
  await expect(page.getByRole('button', { name: 'People', exact: true })).toBeVisible()
  const isPhone = (page.viewportSize()?.width ?? 0) < 768
  await expect(inMenu).toBeVisible({ visible: isPhone })
  await expect(inBar).toBeVisible({ visible: !isPhone })
  if (!isPhone) await more.click()
  await (isPhone ? inMenu : inBar).click()
  await expect(page.getByRole('heading', { name: 'Packing list' })).toBeVisible()
}

test('two people pack from one list, live, and it can be read offline', async ({ page: anna, browser }) => {
  test.slow()
  const ben = await (await browser.newContext()).newPage()
  await anna.setViewportSize({ width: 375, height: 812 })
  await anna.goto('/')
  await anna.getByRole('button', { name: 'Create an account' }).click()
  await signUp(anna, 'Anna')
  await anna.getByRole('button', { name: 'New trip' }).click()
  await anna.getByRole('textbox', { name: 'Name' }).fill('Lisbon')
  await anna.getByLabel('First day').fill('2027-05-12')
  await anna.getByLabel('Last day').fill('2027-05-14')
  await anna.getByRole('button', { name: 'Create trip' }).click()
  await anna.getByRole('button', { name: 'More about this trip' }).click()
  await anna.getByRole('button', { name: 'People', exact: true }).click()
  await anna.getByRole('button', { name: 'Create invite link' }).click()
  const link = await anna.getByLabel('Invite link').inputValue()
  await anna.getByRole('button', { name: 'Close' }).click()

  await openList(anna)
  await expect(anna.getByText('Nothing on the list yet.')).toBeVisible()
  await anna.getByRole('button', { name: 'Add Passport or ID' }).click()
  await expect(anna.getByRole('button', { name: 'Add Passport or ID' })).toHaveCount(0)
  await shot(anna, 'usual')
  await anna.getByLabel('What to bring').fill('Tent')
  await anna.keyboard.press('Enter')
  await expect(anna.getByLabel('What to bring')).toHaveValue('')
  await expect(anna.getByRole('combobox')).toHaveCount(0) // Alone, there is nobody to choose.
  await anna.getByRole('checkbox', { name: 'Passport or ID' }).check()
  await expect(anna.getByText('1 of 2 packed')).toBeVisible()

  await ben.goto(link)
  await signUp(ben, 'Ben')
  await ben.getByRole('button', { name: 'Join trip' }).click()
  await openList(ben)
  await expect(ben.getByRole('region', { name: 'Anna' }).getByRole('checkbox', { name: 'Passport or ID' })).toBeChecked()
  // With things on the list, the usual ones wait behind their names.
  await expect(ben.getByRole('button', { name: 'Add Passport or ID' })).toBeHidden()
  await ben.getByText(/^Documents/).click()
  await expect(ben.getByRole('button', { name: 'Add Passport or ID' })).toBeVisible()

  // Nobody reloads anything from here on.
  await anna.getByLabel('Who brings Tent').selectOption({ label: 'Ben' })
  await expect(ben.getByRole('region', { name: 'You' }).getByRole('checkbox', { name: 'Tent' })).toBeVisible()
  await ben.getByRole('checkbox', { name: 'Tent' }).check()
  await expect(anna.getByText('All packed.')).toBeVisible()
  await anna.getByLabel('What to bring').fill('First aid kit for the whole group and some more plasters')
  await anna.getByRole('button', { name: 'Add', exact: true }).click()
  await anna.getByLabel(/^Who brings First aid/).selectOption({ label: 'Nobody yet' })
  await expect(ben.getByRole('region', { name: 'Nobody yet' }).getByText(/First aid/)).toBeVisible()
  await shot(anna, 'phone')
  await ben.setViewportSize({ width: 1440, height: 900 })
  await shot(ben, 'computer')
  for (const width of [320, 1440]) {
    await anna.setViewportSize({ width, height: 800 })
    expect(await anna.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scrolling at ${width}`).toBe(true)
  }
  expect((await new AxeBuilder({ page: anna }).analyze()).violations.map((v) => v.id)).toEqual([])

  await ben.getByRole('button', { name: 'Remove Tent' }).click()
  await expect(anna.getByRole('checkbox', { name: 'Tent' })).toHaveCount(0)
  await ben.getByRole('button', { name: 'Undo' }).click()
  await expect(anna.getByRole('checkbox', { name: 'Tent' })).toBeChecked()

  await anna.context().setOffline(true)
  await expect(anna.getByLabel('What to bring')).toHaveCount(0)
  await expect(anna.getByRole('checkbox', { name: 'Tent' })).toBeDisabled()
})

test('a whole group is added at once', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await signUp(page, 'Anna')
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Lisbon')
  await page.getByLabel('First day').fill('2027-05-12')
  await page.getByLabel('Last day').fill('2027-05-14')
  await page.getByRole('button', { name: 'Create trip' }).click()
  await page.getByRole('navigation', { name: 'Trip' }).getByRole('link', { name: 'Packing' }).click()
  let saved = 0
  page.on('response', (answer) => { if (answer.request().method() === 'POST' && answer.url().includes('/packing_items') && answer.ok()) saved++ })
  await page.getByRole('button', { name: 'Add Tickets' }).click()
  await page.getByRole('button', { name: 'Add all: Documents' }).click()
  await expect(page.getByText('0 of 4 packed')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add all: Documents' })).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: 'Tickets' })).toHaveCount(1)
  await expect.poll(() => saved).toBe(4)
  await page.reload()
  await expect(page.getByText('0 of 4 packed')).toBeVisible()
})
