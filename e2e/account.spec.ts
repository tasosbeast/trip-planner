import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const shot = async (page: Page, name: string) => { if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/account-${name}.png`, fullPage: true }) }

async function signUp(page: Page, name: string) {
  const [email, password] = [`${randomUUID()}@example.test`, randomUUID()]
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Your trips' })).toBeVisible()
  return { email, password }
}

type Client = { supabase: {
  rpc: (name: string, args?: object) => Promise<{ data: unknown; error: unknown }>
  from: (table: string) => { insert: (row: object) => Promise<{ error: unknown }>; select: (what: string) => Promise<{ data: unknown }> }
  storage: { from: (bucket: string) => { upload: (path: string, file: File, options: object) => Promise<{ error: unknown }>; list: (path: string) => Promise<{ data: { name: string }[] | null }> } }
} }

/** A trip with one booking and its file, made beside the screens. */
const makeTrip = (page: Page, name: string) => page.evaluate(async (name) => {
  const { supabase } = await import(/* @vite-ignore */ '/src/lib/supabase.ts' as string) as Client
  const { data } = await supabase.rpc('create_trip', { name, start_date: '2027-05-12', end_date: '2027-05-15', currency: 'EUR' })
  const { id } = data as { id: string }
  const { data: token } = await supabase.rpc('create_invite', { trip: id })
  return { id, token: token as string }
}, name)

const addFile = (page: Page, trip: string, title: string) => page.evaluate(async ({ trip, title }) => {
  const { supabase } = await import(/* @vite-ignore */ '/src/lib/supabase.ts' as string) as Client
  const [booking, path] = [crypto.randomUUID(), `${trip}/${crypto.randomUUID()}`]
  const results = [
    await supabase.from('bookings').insert({ id: booking, trip_id: trip, kind: 'stay', title, start_date: '2027-05-12', end_date: '2027-05-13' }),
    await supabase.storage.from('trip-files').upload(path, new File(['%PDF-1.4'], 'f', { type: 'application/pdf' }), { contentType: 'application/pdf' }),
    await supabase.from('booking_files').insert({ booking_id: booking, trip_id: trip, path, name: `${title}.pdf`, size: 8 }),
  ]
  const failed = results.find((r) => r.error)
  if (failed) throw new Error(JSON.stringify(failed.error))
}, { trip, title })

test('deleting an account takes what is yours, and leaves friends their trip', async ({ page, browser }) => {
  test.slow()
  const friend = await (await browser.newContext()).newPage()
  await signUp(friend, 'Nina')
  const shared = await makeTrip(friend, 'Nina in Rome')
  await addFile(friend, shared.id, 'Hotel')

  await page.setViewportSize({ width: 375, height: 812 })
  const { email, password } = await signUp(page, 'Omar')
  const own = await makeTrip(page, 'Omar in Oslo')
  await addFile(page, own.id, 'Cabin')
  const token = shared.token
  await page.evaluate(async (token) => {
    const { supabase } = await import(/* @vite-ignore */ '/src/lib/supabase.ts' as string) as Client
    await supabase.rpc('join_trip', { token })
  }, token)
  await friend.evaluate(async (token) => {
    const { supabase } = await import(/* @vite-ignore */ '/src/lib/supabase.ts' as string) as Client
    await supabase.rpc('join_trip', { token })
  }, own.token)
  await addFile(page, shared.id, 'Omar ticket')

  // Omar paid for a dinner of both.
  await page.goto(`/trips/${shared.id}/budget`)
  await page.getByRole('button', { name: 'Add expense' }).click()
  await page.getByLabel('What was it for').fill('Pizza')
  await page.getByLabel(/^Amount/).fill('30')
  await page.getByRole('button', { name: 'Save expense' }).click()
  await expect(page.getByText('Pizza')).toBeVisible()

  await page.goto('/')
  await page.getByRole('link', { name: 'Account', exact: true }).click()
  await expect(page.getByText('Omar in Oslo')).toBeVisible()
  await expect(page.getByText('The other person on it loses it too.')).toBeVisible()
  await expect(page.getByText('Nina in Rome')).toHaveCount(0)
  await shot(page, 'page')
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => [v.id, v.nodes.map((n) => n.html + n.failureSummary)])).toEqual([])
  await page.getByRole('button', { name: 'Delete account' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Write your email to confirm').fill('someone@example.test')
  await dialog.getByRole('button', { name: 'Delete for good' }).click()
  await expect(dialog.getByRole('alert')).toContainText(email)
  await shot(page, 'dialog')
  expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations.map((v) => v.id)).toEqual([])

  await page.route('**/rpc/delete_account', (route) => route.abort())
  await dialog.getByLabel('Write your email to confirm').fill(email.toUpperCase())
  await dialog.getByRole('button', { name: 'Delete for good' }).click()
  await expect(dialog.getByRole('alert')).toContainText('was not deleted')
  await page.unroute('**/rpc/delete_account')
  await dialog.getByRole('button', { name: 'Delete for good' }).click()
  await expect(page.getByText('Your account is deleted.')).toBeVisible()
  await shot(page, 'gone')

  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toBeVisible()

  await friend.goto('/')
  await expect(friend.getByText('Nina in Rome').first()).toBeVisible()
  await expect(friend.getByText('Omar in Oslo')).toHaveCount(0)
  await friend.goto(`/trips/${shared.id}/budget`)
  await expect(friend.getByText('Pizza')).toBeVisible()
  await expect(friend.getByText(/Deleted account/).first()).toBeVisible()
  await expect(friend.getByText('Omar')).toHaveCount(0)
  await shot(friend, 'friend')
  const files = await friend.evaluate(async (trip) => {
    const { supabase } = await import(/* @vite-ignore */ '/src/lib/supabase.ts' as string) as Client
    const [{ data: rows }, { data: stored }] = [await supabase.from('booking_files').select('name'), await supabase.storage.from('trip-files').list(trip)]
    return { rows, stored: stored?.length }
  }, shared.id)
  expect(files).toEqual({ rows: [{ name: 'Hotel.pdf' }], stored: 1 })
})

test('what happens to your data can be read before signing up', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await shot(page, 'sign-up')
  await page.getByRole('link', { name: 'What happens to your data' }).click()
  await expect(page.getByRole('heading', { name: 'Your data and privacy' })).toBeVisible()
  await shot(page, 'privacy')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => [v.id, v.nodes.map((n) => n.html + n.failureSummary)])).toEqual([])
  await page.getByRole('link', { name: 'Back to the app' }).click()
  await expect(page.getByRole('link', { name: 'Look at an example trip' })).toBeVisible()
})

test('new people meet the example first', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await expect(page.getByRole('form')).toBeHidden()
  await shot(page, 'first')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeFocused()
  await expect(page.getByLabel('Email')).toBeVisible()
  await shot(page, 'first-open')

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(page.getByRole('form')).toBeVisible()
  await shot(page, 'first-wide')
  await page.getByRole('link', { name: 'Look at an example trip' }).click()
  // The first day fills the map, and the flight waits behind its button.
  await expect(page.getByRole('button', { name: 'One day' })).toHaveAttribute('aria-pressed', 'true')
})
