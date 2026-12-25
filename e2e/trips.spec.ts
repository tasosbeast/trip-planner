import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

// Throwaway accounts in the local database only.
async function signUp(page: Page, name: string) {
  const password = randomUUID()
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
}

test('create, edit, reload and delete a trip; nobody else can open it', async ({ page, browser }) => {
  await page.goto('/')
  await signUp(page, 'Anna')
  await expect(page.getByRole('heading', { name: 'Your trips' })).toBeVisible()

  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Ταξίδι στη Λισαβόνα')
  await page.getByLabel('First day').fill('2027-05-12')
  await page.getByLabel('Last day').fill('2027-05-15')
  await page.getByLabel(/Budget/).fill('1200,50')
  await page.getByRole('button', { name: 'Create trip' }).click()
  await expect(page.getByRole('heading', { name: 'Ταξίδι στη Λισαβόνα' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Saturday 15 May' })).toBeVisible()
  const address = page.url()

  await page.getByRole('button', { name: 'More about this trip' }).click()
  await page.getByRole('button', { name: 'Edit trip' }).click()
  await expect(page.getByLabel(/Budget/)).toHaveValue('1200.50')
  await page.getByLabel('Last day').fill('2027-05-16')
  await page.getByRole('button', { name: 'Save changes' }).click()
  // Shown once saved. Reloading before that would cut the saving short.
  await expect(page.getByRole('region', { name: 'Sunday 16 May' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Sunday 16 May' })).toBeVisible()

  const other = await (await browser.newContext()).newPage()
  await other.goto(address)
  await signUp(other, 'Someone else')
  await expect(other.getByText('This trip does not exist, or you are not on it.')).toBeVisible()
  await expect(other.getByText('Λισαβόνα')).toHaveCount(0)

  await page.getByRole('button', { name: 'More about this trip' }).click()
  await page.getByRole('button', { name: 'Delete trip' }).click()
  await page.getByRole('button', { name: 'Delete trip' }).click()
  await expect(page.getByText('Where to first?')).toBeVisible()
})

test('the next person on the same computer does not see earlier trips', async ({ page }) => {
  await page.goto('/')
  await signUp(page, 'First')
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Private trip')
  await page.getByLabel('First day').fill('2027-01-01')
  await page.getByRole('button', { name: 'Create trip' }).click()
  await page.getByRole('link', { name: 'Your trips' }).click()
  await expect(page.getByText('Private trip')).toBeVisible()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await signUp(page, 'Second')
  await expect(page.getByText('Where to first?')).toBeVisible()
  await expect(page.getByText('Private trip')).toHaveCount(0)
})

test('a wrong password explains itself', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Email').fill('nobody@example.test')
  await page.getByLabel('Password').fill('not-the-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toHaveText('That email and password do not match an account.')
})

test('a reached limit is explained', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Max')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'New trip' }).click()
  // Fifty trips, made beside the app as fast as someone who means harm would.
  await page.evaluate(async () => {
    const { supabase } = await import(/* @vite-ignore */ '/src/lib/supabase.ts' as string) as { supabase: { rpc: (name: string, args: object) => Promise<unknown> } }
    await Promise.all(Array.from({ length: 50 }, (_, i) => supabase.rpc('create_trip', { name: `Trip ${i}`, start_date: '2027-05-12', end_date: '2027-05-15', currency: 'EUR' })))
  })
  await page.getByRole('textbox', { name: 'Name' }).fill('One more')
  await page.getByLabel('First day').fill('2027-06-01')
  await page.getByLabel('Last day').fill('2027-06-03')
  await page.getByRole('button', { name: 'Create trip' }).click()
  await expect(page.getByRole('alert')).toHaveText('You have 50 trips, the most one person can have. Delete one you no longer need.')
})
