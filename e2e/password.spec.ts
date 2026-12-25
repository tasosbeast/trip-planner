import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

// The link itself arrives by email, so these cover what comes before and after opening it.
test('ask for a link, without learning who has an account', async ({ page }) => {
  let asked: { url: string; body: string } | null = null
  await page.route('**/auth/v1/recover*', (route) => {
    asked = { url: route.request().url(), body: route.request().postData() ?? '' }
    return route.fulfill({ json: {} })
  })
  await page.goto('/')
  await page.getByLabel('Email').fill('anna@example.test')
  await page.getByRole('button', { name: 'Forgot your password?' }).click()
  await expect(page.getByLabel('Email')).toHaveValue('anna@example.test')
  await page.getByRole('button', { name: 'Email me a link' }).click()
  await expect(page.getByText('If anna@example.test has an account, a link is on its way.')).toBeVisible()
  expect(asked!.body).toContain('anna@example.test')
  expect(new URL(asked!.url).searchParams.get('redirect_to')).toBe('http://localhost:5173/new-password')

  await page.route('**/auth/v1/recover*', (route) => route.fulfill({ status: 429, headers: { 'X-Supabase-Api-Version': '2024-01-01', 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'X-Supabase-Api-Version' }, json: { code: 'over_email_send_rate_limit', message: 'x' } }))
  await page.getByRole('button', { name: 'Send it again' }).click()
  await page.getByRole('button', { name: 'Email me a link' }).click()
  await expect(page.getByRole('alert')).toContainText('Too many emails were asked for.')
  await page.getByRole('button', { name: 'Back to sign in' }).click()
  await expect(page.getByLabel('Password')).toBeVisible()
})

test('an old link says so and offers a new one', async ({ page }) => {
  await page.goto('/new-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')
  await expect(page.getByText('That link has expired or was already used.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Email me a link' })).toBeVisible()
  // Remembering the password after all leads to the trips.
  await page.getByRole('button', { name: 'Back to sign in' }).click()
  await expect(page.getByLabel('Password')).toBeVisible()
  await expect(page).toHaveURL('/')
})

test('a new password replaces the old one', async ({ page }) => {
  const [email, before, after] = [`${randomUUID()}@example.test`, randomUUID(), randomUUID()]
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(before)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Your trips' })).toBeVisible()
  await page.goto('/new-password')
  await page.getByLabel('New password').fill(before)
  await page.getByRole('button', { name: 'Save password' }).click()
  await expect(page.getByRole('alert')).toContainText('That is your current password.')
  await page.getByLabel('New password').fill(after)
  await page.getByRole('button', { name: 'Save password' }).click()
  await expect(page.getByRole('heading', { name: 'Your password is changed' })).toBeVisible()
  await page.getByRole('link', { name: 'Go to your trips' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(before)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toContainText('do not match')
  await page.getByLabel('Password').fill(after)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Your trips' })).toBeVisible()
})

test('a link made by hand lets one person choose a new password, once', async ({ page, browser }) => {
  test.slow()
  const [email, after] = [`${randomUUID()}@example.test`, randomUUID()]
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Your trips' })).toBeVisible()
  await page.getByRole('button', { name: 'Sign out' }).click()

  const said = execFileSync('node', ['scripts/new-password.mjs', email, '--local'], { encoding: 'utf8' })
  const link = /http:\/\/localhost:5173\/reset#\S+/.exec(said)?.[0] ?? ''
  expect(said).not.toMatch(/sb_secret_|eyJ/)
  await page.goto(link)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByText(`For ${email}`)).toBeVisible()
  await page.getByLabel('New password').fill(after)
  await page.getByRole('button', { name: 'Save password' }).click()
  await expect(page.getByRole('heading', { name: 'Your password is changed' })).toBeVisible()

  const other = await (await browser.newContext()).newPage()
  await other.goto(link)
  await other.getByRole('button', { name: 'Continue' }).click()
  await expect(other.getByRole('heading', { name: 'This link does not work any more' })).toBeVisible()
  await other.goto('/')
  await other.getByLabel('Email').fill(email)
  await other.getByLabel('Password').fill(after)
  await other.getByRole('button', { name: 'Sign in' }).click()
  await expect(other.getByRole('heading', { name: 'Your trips' })).toBeVisible()
  await other.context().close()
})
