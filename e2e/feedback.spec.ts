import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const shot = async (page: Page, name: string) => { if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/feedback-${name}.png` }) }

test('someone writes what they think, and it reaches whoever runs the app', async ({ page }) => {
  test.slow()
  await page.setViewportSize({ width: 375, height: 812 })
  const [email, words] = [`${randomUUID()}@example.test`, `The map is slow ${randomUUID()}`]
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Tess')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Your trips' })).toBeVisible()
  await shot(page, 'home')
  await page.getByRole('button', { name: 'Send feedback' }).click()
  const dialog = page.getByRole('dialog', { name: 'Send feedback' })
  await dialog.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Write what you want to say first.')

  await page.route('**/rest/v1/feedback*', (route) => route.abort())
  await dialog.getByLabel('Your feedback').fill(words)
  await dialog.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('It was not sent.')
  await expect(dialog.getByLabel('Your feedback')).toHaveValue(words)
  await page.unroute('**/rest/v1/feedback*')
  await shot(page, 'dialog')
  expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations.map((v) => v.id)).toEqual([])
  await dialog.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(dialog.getByText('Your feedback was sent.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Done' }).click()
  await expect(dialog).toHaveCount(0)

  const read = execFileSync('node', ['scripts/feedback.mjs', '--local'], { encoding: 'utf8' })
  expect(read).toContain(words)
  expect(read).toContain(`Tess <${email}>`)
})

async function join(page: Page, name: string) {
  const email = `${randomUUID()}@example.test`
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Your trips' })).toBeVisible()
  return email
}

test('only who runs the app can read it there', async ({ page, browser }) => {
  test.slow()
  const words = `Where is the budget? ${randomUUID()}`
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } })
  const tester = await context.newPage()
  await join(tester, 'Tess')
  await tester.getByRole('button', { name: 'Send feedback' }).click()
  await tester.getByLabel('Your feedback').fill(words)
  await tester.getByRole('button', { name: 'Send', exact: true }).click()
  await tester.getByRole('button', { name: 'Done' }).click()
  await expect(tester.getByRole('link', { name: /Read feedback/ })).toHaveCount(0)
  await tester.goto('/feedback')
  await expect(tester.getByRole('heading', { name: 'Your trips' })).toBeVisible()
  await tester.goto('/numbers')
  await expect(tester.getByRole('heading', { name: 'Your trips' })).toBeVisible()
  await expect(tester.getByRole('link', { name: 'Numbers' })).toHaveCount(0)
  await context.close()

  const email = await join(page, 'Olga')
  // Nobody can do this from the app.
  execFileSync('docker', ['exec', 'supabase_db_trip_planner', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', `insert into private.app_owners (user_id) select id from auth.users where email = '${email}'`])
  await page.reload()
  await page.getByRole('link', { name: /^Read feedback \(\d+ new\)$/ }).click()
  const row = page.getByRole('listitem').filter({ hasText: words })
  await expect(row.getByRole('heading', { name: /^Tess .*New$/ })).toBeVisible()
  await expect(row.getByText('Your trips')).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  await shot(page, 'list-wide')
  await page.setViewportSize({ width: 375, height: 812 })
  await shot(page, 'list')
  await page.getByRole('link', { name: 'Your trips' }).click()
  await expect(page.getByRole('link', { name: /^Read feedback/ })).toBeVisible()
  await shot(page, 'owner-home')
  await page.getByRole('link', { name: /^Read feedback/ }).click()
  await expect(row).toBeVisible()
  await expect(row.getByText('New', { exact: true })).toHaveCount(0)

  await page.getByRole('link', { name: 'Your trips' }).click()
  await page.getByRole('link', { name: 'Numbers' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Sent feedback' })).toContainText(/[1-9]\d* of \d+/)
  await expect(page.getByText('Tess')).toHaveCount(0)
  await shot(page, 'numbers')
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  await page.setViewportSize({ width: 1440, height: 900 })
  await shot(page, 'numbers-wide')
})
