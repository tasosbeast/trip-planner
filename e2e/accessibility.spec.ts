import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })

async function check(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    // Drawn by the map library.
    .exclude('.maplibregl-ctrl-attrib')
    // Pins stand where the places are, so close ones overlap until you zoom in. The plan lists them all.
    .options({ rules: { 'target-size': { enabled: where !== 'map' } } })
    .analyze()
  expect.soft(violations.map((v) => `${where}: ${v.id} ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} ${n.any[0]?.message ?? ''}`).join(' | ')}`)).toEqual([])
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), `${where} is wider than the phone`).toBeLessThanOrEqual(375)
}

test('the plan is accessible on a phone', async ({ page }) => {
  await page.goto('/example')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await check(page, 'plan')
  await page.getByRole('button', { name: /^Opening hours: / }).click()
  await check(page, 'hours to check')
  await page.getByRole('dialog').getByRole('button', { name: /MAAT|São Jorge/ }).first().click()
  await page.getByLabel(/^Paste the hours/).fill('Wed 9:00-13:00, 15:00-19:00')
  await expect(page.getByLabel('Wednesday opens again')).toHaveValue('15:00')
  await check(page, 'opening hours')
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Map', exact: true }).click()
  await check(page, 'map')
})

test('your screens are accessible on a phone', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByLabel('Password')).toBeVisible()
  await check(page, 'sign in')
  await page.getByRole('button', { name: 'Forgot your password?' }).click()
  await check(page, 'forgot password')
  await page.getByRole('button', { name: 'Back to sign in' }).click()
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'New trip' }).click()
  await check(page, 'new trip')
  await page.getByRole('textbox', { name: 'Name' }).fill('Lisbon')
  await page.getByLabel('First day').fill('2027-05-12')
  await page.getByLabel('Last day').fill('2027-05-14')
  await page.getByRole('button', { name: 'Create trip' }).click()
  await expect(page.getByRole('heading', { name: 'Lisbon', level: 1 })).toBeVisible()
  await check(page, 'empty trip')
  for (const [button, close] of [['Add a stay', 'Cancel'], ['Add a ticket', 'Cancel'], ['People', 'Close']] as const) {
    await page.getByRole('button', { name: button }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await check(page, button)
    await page.getByRole('dialog').getByRole('button', { name: close, exact: true }).click()
  }
  await page.getByRole('link', { name: 'Budget' }).click()
  await page.getByRole('button', { name: 'Add expense' }).click()
  await check(page, 'expense')
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  await check(page, 'budget')
  await page.goto('/')
  await expect(page.getByRole('link', { name: /Lisbon/ })).toBeVisible()
  await check(page, 'trips')
  await page.goto('/year/2027')
  await expect(page.getByRole('region', { name: 'May 2027' })).toBeVisible()
  await check(page, 'year')
})
