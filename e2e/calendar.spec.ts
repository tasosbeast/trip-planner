import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const shot = async (page: Page, name: string) => { if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/calendar-${name}.png`, fullPage: true }) }

test('the example can be seen as a calendar, and leads back to a stop', async ({ page }) => {
  await page.route(/openfreemap|openstreetmap|transitous|open-meteo/, (route) => route.abort())
  await page.goto('/example')
  await page.getByRole('button', { name: 'Calendar' }).click()
  await expect(page).toHaveTitle('Lisbon in May')
  const wednesday = page.getByRole('article').filter({ hasText: 'Wed 12 May' })
  await expect(wednesday.getByRole('button', { name: /Athens to Lisbon/ })).toContainText('05:50 to 08:20')
  await expect(wednesday.getByRole('button', { name: /Miradouro da Graça/ })).toContainText('about')
  await expect(wednesday.getByRole('button', { name: /Guesthouse in Baixa/ })).toContainText('Check in 15:00')
  // Side by side, with later things lower.
  const [castle, monastery, lunch] = await Promise.all(['São Jorge Castle', 'Jerónimos Monastery', 'Lunch in Alfama'].map((name) => page.getByRole('button', { name: new RegExp(name) }).boundingBox()))
  expect(monastery!.x).toBeGreaterThan(castle!.x + castle!.width)
  expect(lunch!.y).toBeGreaterThan(castle!.y + castle!.height)
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])

  // One page of paper, without buttons.
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1')
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
  // Still one page with many bookings on a day.
  const stay = page.getByRole('button', { name: /Check in 15:00/ }).locator('..')
  await stay.evaluate((li) => { for (let i = 0; i < 6; i++) li.after(li.cloneNode(true)) })
  expect((await page.pdf({ preferCSSPageSize: true })).toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
  await stay.first().evaluate((li) => { while (li.nextSibling) li.nextSibling.remove() })
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Back to the plan' })).toBeHidden()
  await page.emulateMedia({ media: 'screen' })

  await page.getByRole('button', { name: /Belém Tower/ }).click()
  await expect(page.getByLabel('Arrive at Belém Tower')).toBeVisible()
  await expect(page).not.toHaveTitle('Lisbon in May')
})

type Client = { supabase: { rpc: (name: string, args: object) => Promise<{ data: { id: string } }>; from: (table: string) => { insert: (rows: object[]) => Promise<{ error: unknown }> } } }

test('a long trip is rows of seven days, and one row to swipe on a phone', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Vera')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Your trips' })).toBeVisible()
  const id = await page.evaluate(async () => {
    const { supabase } = await import(/* @vite-ignore */ '/src/lib/supabase.ts' as string) as Client
    const { data: trip } = await supabase.rpc('create_trip', { name: 'Ten days in Japan', start_date: '2027-05-12', end_date: '2027-05-21', currency: 'EUR' })
    const stop = (day_index: number, title: string, time: string | null, visit_minutes: number | null) => ({ trip_id: trip.id, type: 'sight', title, day_index, time, visit_minutes })
    const { error } = await supabase.from('items').insert([
      stop(0, 'Tokyo National Museum', '10:00', 120), stop(0, 'Tea ceremony in Hamarikyu', '11:00', 60), stop(0, 'Ramen', '13:00', 30),
      stop(2, 'Kabukiza Theatre', '18:30', 240), stop(4, 'Senso-ji before the crowds', '06:30', 45), stop(8, 'Fushimi Inari', null, null),
    ])
    if (error) throw new Error(JSON.stringify(error))
    return trip.id
  })
  await page.goto(`/trips/${id}`)
  await page.keyboard.press('Escape')
  await page.goto(`/trips/${id}/calendar`)
  await expect(page.getByRole('region')).toHaveCount(2)
  const [museum, tea] = await Promise.all(['Tokyo National Museum', 'Tea ceremony'].map((name) => page.getByRole('article').getByRole('button', { name: new RegExp(name) }).boundingBox()))
  await expect(page.getByRole('list', { name: 'Stops that overlap' }).getByRole('button')).toHaveText('12 May, Tea ceremony in Hamarikyu: overlaps Tokyo National Museum, 10:00 to 12:00')
  // Both are on at eleven, so they share the width.
  expect(tea!.x).toBeGreaterThanOrEqual(museum!.x + museum!.width)
  // An empty day is as wide as the others, with its hours all across.
  const empty = page.getByRole('article').filter({ hasText: 'Thu 13 May' })
  const [column, grid] = await Promise.all([empty.boundingBox(), empty.locator('ol').boundingBox()])
  expect(column!.width - grid!.width).toBeLessThan(2)
  await shot(page, 'long')
  if (process.env.SHOT) await page.pdf({ path: `${process.env.SHOT}/calendar-long.pdf`, preferCSSPageSize: true })
  expect((await page.pdf({ preferCSSPageSize: true })).toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(2)

  await page.setViewportSize({ width: 375, height: 812 })
  const [first, third, fourth] = await Promise.all(['Wed 12 May', 'Fri 14 May', 'Sat 15 May'].map((name) => page.getByRole('article').filter({ hasText: name }).boundingBox()))
  expect(first!.y).toBe(third!.y)
  expect(third!.x + third!.width).toBeLessThanOrEqual(376)
  expect(fourth!.x).toBeGreaterThanOrEqual(374)
  // Swiping keeps the hours at the side, and scrolling keeps the days at the top.
  const morning = page.getByText('09:00', { exact: true }).first()
  const heading = page.locator('.weeks-dates').getByText('20 May')
  const side = (await morning.boundingBox())!.x
  await page.locator('.weeks').evaluate((row) => { row.scrollTo(row.scrollWidth, 0) })
  await expect(page.getByRole('button', { name: /Fushimi Inari/ })).toBeInViewport()
  expect((await morning.boundingBox())!.x).toBeCloseTo(side, 0)
  const { x, y: top } = (await heading.boundingBox())!
  expect(x).toBeCloseTo((await page.getByRole('article').filter({ hasText: 'Thu 20 May' }).boundingBox())!.x, 0)
  // Down is the page itself, as on every other screen, so nothing inside takes over the swipe.
  await page.mouse.move(200, 400)
  await page.mouse.wheel(0, 500)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(top)
  expect(await page.locator('.weeks').evaluate((row) => row.scrollHeight - row.clientHeight)).toBe(0)
  expect((await heading.boundingBox())!.y).toBeLessThan(2)
  await shot(page, 'phone-later')
  await page.evaluate(() => { scrollTo(0, 0); document.querySelector('.weeks')?.scrollTo(0, 0) })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await shot(page, 'phone')
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  await page.getByRole('navigation', { name: 'Trip' }).getByRole('link', { name: 'Plan' }).click()
  await expect(page.getByRole('link', { name: 'Calendar' })).toBeVisible()
  await shot(page, 'plan-phone')
})
