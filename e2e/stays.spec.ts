import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

type Client = { supabase: { rpc: (name: string, args: object) => Promise<{ data: { id: string } }>; from: (table: string) => { insert: (rows: object[]) => Promise<{ error: unknown }> } } }

test('a day between two stays goes from one to the other', async ({ page }) => {
  await page.route(/routed-|routing\.|transitous|open-meteo/, (route) => route.abort())
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Vera')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Your trips' })).toBeVisible()
  const id = await page.evaluate(async () => {
    const { supabase } = await import(/* @vite-ignore */ '/src/lib/supabase.ts' as string) as Client
    const { data: trip } = await supabase.rpc('create_trip', { name: 'Safari', start_date: '2027-01-17', end_date: '2027-01-19', currency: 'EUR' })
    const stay = (title: string, start_date: string, end_date: string, start_time: string | null, lat: number, lng: number) => ({ trip_id: trip.id, kind: 'stay', title, start_date, end_date, start_time, lat, lng })
    const added = await Promise.all([
      supabase.from('items').insert([{ trip_id: trip.id, type: 'sight', title: 'Tarangire National Park', day_index: 1, time: '08:45', visit_minutes: 360, lat: -3.83, lng: 36 }]),
      supabase.from('bookings').insert([stay('Karatu Lodge', '2027-01-17', '2027-01-18', null, -3.34, 35.67), stay('Arusha Lodge', '2027-01-18', '2027-01-19', '20:00', -3.37, 36.69)]),
    ])
    const error = added.find((a) => a.error)?.error
    if (error) throw new Error(JSON.stringify(error))
    return trip.id
  })
  await page.goto(`/trips/${id}`)
  const skip = page.getByRole('button', { name: /^(Skip|Close|Not now)/ })
  if (await skip.first().isVisible({ timeout: 1500 }).catch(() => false)) await skip.first().click()

  const monday = page.getByRole('region', { name: 'Monday 18 January' })
  const rows = monday.locator('.stops .stop')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(0)).toContainText('Check out Karatu Lodge')
  await expect(rows.nth(1)).toContainText('Tarangire National Park')
  await expect(rows.nth(2)).toContainText('Check in Arusha Lodge')
  await expect(rows.nth(2)).toContainText('20:00')
  await expect(monday.getByRole('button', { name: /Arusha Lodge/ }).and(page.locator('.booking-row'))).toHaveCount(0)

  // The way to a stay is chosen and kept like any other.
  await monday.getByLabel('How you get to Arusha Lodge').selectOption('car')
  await monday.getByLabel('How you get to Tarangire National Park').selectOption('car')
  await expect(monday.getByRole('button', { name: /ways to get to Arusha Lodge/ })).toContainText(/\d/)
  await page.waitForTimeout(500)
  await page.reload()
  await expect(monday.getByLabel('How you get to Arusha Lodge')).toHaveValue('car')
  await monday.getByRole('button', { name: 'Monday 18 January', exact: true }).click()
  await page.waitForTimeout(process.env.SHOT ? 4000 : 0)
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/stays-pc.png` })
  expect((await new AxeBuilder({ page }).include('.plan-panel').analyze()).violations.map((v) => v.id)).toEqual([])
  await monday.getByRole('button', { name: /Check out Karatu Lodge/ }).click()
  await expect(page.getByRole('dialog')).toContainText('Karatu Lodge')
})
