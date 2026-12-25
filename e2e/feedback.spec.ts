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
