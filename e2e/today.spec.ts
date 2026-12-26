import AxeBuilder from '@axe-core/playwright'
import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const date = (days: number) => {
  const day = new Date()
  day.setDate(day.getDate() + days)
  return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}
/** Always before the real time, so the sign-in never looks run out. */
const clock = (page: Page, time: string, day = -1) => page.clock.setFixedTime(new Date(`${date(day)}T${time}:00`))
const week = (from: string, to: string) => ({ week: Array.from({ length: 7 }, () => [[from, to]]), lastEntry: null, closedOn: [], note: null, checkedOn: date(-9) })

/** A trip of four days whose second was yesterday, with plans on it. */
async function start(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Lisbon')
  await page.getByLabel('First day').fill(date(-2))
  await page.getByLabel('Last day').fill(date(1))
  await page.getByRole('button', { name: 'Create trip' }).click()
  await expect(page.getByRole('heading', { name: 'Lisbon', level: 1 })).toBeVisible()
  const trip = page.url().split('/').pop() ?? ''
  const stop = (position: number, title: string, lat: number, lng: number, more: object) =>
    ({ id: randomUUID(), trip_id: trip, day_index: 1, position, title, type: 'sight', lat, lng, time: null, travel_mode: null, opening_hours: null, notes: null, booking_ref: null, visit_minutes: null, ...more })
  const rows = {
    items: [
      stop(0, 'Jerónimos Monastery', 38.6979, -9.2068, { time: '09:30', visit_minutes: 60 }),
      stop(1, 'Belém Tower', 38.6916, -9.216, { time: '12:30', travel_mode: 'walk', booking_ref: 'BT-77', notes: 'Tickets are on the phone', opening_hours: week('10:00', '18:00') }),
      stop(2, 'MAAT museum', 38.6959, -9.1949, { time: '16:00', travel_mode: 'bus', opening_hours: week('10:00', '16:30') }),
      stop(0, 'Pena Palace', 38.7876, -9.3906, { day_index: 2, time: '10:30' }),
    ],
    bookings: [{
      id: randomUUID(), trip_id: trip, kind: 'stay', title: 'Guesthouse in Baixa', start_date: date(-2), start_time: '15:00', end_date: date(1), end_time: '11:00',
      address: 'Rua Augusta 1, Lisbon', lat: 38.7109, lng: -9.1383, booking_ref: 'GH-42',
    }],
  }
  const problem = await page.evaluate(async ({ items, bookings }) => {
    const { supabase } = await import(/* @vite-ignore */ `${location.origin}/src/lib/supabase.ts`)
    return ((await supabase.from('items').insert(items)).error ?? (await supabase.from('bookings').insert(bookings)).error)?.message ?? null
  }, rows)
  expect(problem).toBeNull()
  return trip
}

test('on the trip, the front page opens the day, with what is next and when to leave', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await start(page)
  await clock(page, '11:40')
  await page.goto('/')
  await page.getByRole('link', { name: 'Open the trip: Lisbon' }).click()
  await expect(page).toHaveURL(/\/today$/)
  await expect(page.getByText('Day 2 of 4')).toBeVisible()
  const next = page.getByRole('region', { name: 'Next Belém Tower' })
  await expect(next).toContainText('Leave by 12:15')
  await expect(next).toContainText('Be there at 12:30.')
  await expect(next).toContainText('on foot from Jerónimos Monastery')
  await expect(next).toContainText('Closes 18:00')
  await expect(next).toContainText('Booking reference BT-77')
  const link = new URL(await next.getByRole('link', { name: 'Google Maps' }).getAttribute('href') ?? '')
  expect(Object.fromEntries(link.searchParams)).toEqual({ api: '1', destination: '38.6916,-9.216', travelmode: 'walking' })
  await expect(next.getByRole('link', { name: 'Start walking' })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('region', { name: 'Later' })).toContainText('Closes 16:30, 30 min after you arrive')
  await expect(page.getByRole('region', { name: 'Tonight' })).toContainText('GH-42')
  await expect(page.getByRole('region', { name: 'Earlier' })).toContainText('Jerónimos Monastery')
  for (const [name, width, height] of [['phone', 375, 812], ['small', 320, 640], ['computer', 1440, 900]] as const) {
    await page.setViewportSize({ width, height })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/today-${name}.png`, fullPage: true })
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  await page.getByRole('button', { name: 'Guesthouse in Baixa' }).click()
  await expect(page.getByRole('dialog', { name: 'Guesthouse in Baixa' })).toContainText('GH-42')
  await page.getByRole('button', { name: 'Close' }).click()

  // A meal without a place opens its search on that day, once.
  await page.getByRole('region', { name: 'Later' }).getByRole('link', { name: 'Find a place' }).first().click()
  await expect(page.getByRole('dialog', { name: 'Find a place for lunch' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Lisbon', level: 1 })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('link', { name: 'Today', exact: true }).click()
  await expect(next).toBeVisible()
})

test('the day moves on with the clock, and outside the trip there is only the plan', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const trip = await start(page)
  await clock(page, '12:25')
  await page.goto(`/trips/${trip}/today`)
  const next = page.locator('.today-next')
  await expect(next).toContainText('Leave now')
  await expect(next).toContainText(/You would get there about 12:4\d/)
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/today-late.png` })

  // Looking at the phone again is enough.
  const lookAgain = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await clock(page, '13:00')
  await lookAgain()
  await expect(page.getByText('By the plan you are at Belém Tower until about 14:00.')).toBeVisible()
  await expect(next.getByRole('heading')).toContainText('MAAT museum')
  await clock(page, '20:00')
  await lookAgain()
  await expect(next).toContainText('Nothing else is planned today')
  await expect(next).toContainText('Tomorrow starts with Pena Palace at 10:30.')
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/today-over.png`, fullPage: true })

  await clock(page, '12:00', -3)
  await page.goto(`/trips/${trip}/today`)
  await expect(page).toHaveURL(new RegExp(`/trips/${trip}$`))
  await expect(page.getByRole('heading', { name: 'Lisbon', level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Today', exact: true })).toHaveCount(0)
})

test('on a phone, the bar at the bottom goes everywhere, and the plan starts high on the screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const trip = await start(page)
  await clock(page, '11:40')
  await page.goto(`/trips/${trip}`)
  const bar = page.getByRole('navigation', { name: 'Trip' })
  await expect(page.getByRole('link', { name: 'Budget' })).toHaveCount(1)
  const first = page.locator('.day').first()
  await expect(first).toBeVisible()
  expect((await first.boundingBox())?.y).toBeLessThan(380)
  const shot = async (name: string) => { if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/bar-${name}.png` }) }
  await shot('plan')
  await page.getByRole('button', { name: 'More about this trip' }).click()
  await shot('more')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'More about this trip' })).toBeFocused()
  await page.getByRole('button', { name: 'Add a stay, ticket or pin' }).click()
  await shot('add')
  await page.keyboard.press('Escape')

  await bar.getByRole('link', { name: 'Budget' }).click()
  await expect(page.getByRole('heading', { name: 'Budget' })).toBeVisible()
  await expect(bar.getByRole('link', { name: 'Budget' })).toHaveAttribute('aria-current', 'page')
  await shot('budget')
  await bar.getByRole('link', { name: 'Today' }).click()
  await expect(page.getByRole('region', { name: 'Next Belém Tower' })).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await expect(page.getByText('Jerónimos Monastery').last()).toBeInViewport({ ratio: 1 })
  await shot('today')
  await bar.getByRole('link', { name: 'Map' }).click()
  await expect(page.locator('.plan-screen')).toHaveAttribute('data-view', 'map')
  await expect(page.getByRole('button', { name: 'Belém Tower' })).toBeVisible()
  await page.waitForTimeout(process.env.SHOT ? 2500 : 0)
  await shot('map')
  await bar.getByRole('button', { name: 'Plan' }).click()
  await expect(page.getByRole('searchbox', { name: 'Add a place or an idea' })).toBeAttached()

  await page.setViewportSize({ width: 320, height: 640 })
  expect(await bar.evaluate((e) => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().left >= 0)).toBe(true)
  await shot('small')
  await page.setViewportSize({ width: 1440, height: 900 })
  // On a computer the same bar is at the top.
  expect((await bar.boundingBox())!.y).toBe(0)
  await expect(page.getByRole('link', { name: 'Budget' })).toBeVisible()
  await page.locator('.plan-panel').evaluate((e) => e.scrollTo(0, 0))
  await shot('computer')
})

test('on the trip, the plan opens at the day it is', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 640 })
  const trip = await start(page)
  await clock(page, '11:40', 0)
  await page.goto(`/trips/${trip}`)
  // The third day. The trip bar would open it as well.
  await expect(page.getByRole('region', { name: /./ }).filter({ hasText: 'Pena Palace' }).getByRole('heading')).toBeInViewport()
  await expect(page.getByRole('heading', { name: 'Lisbon', level: 1 })).not.toBeInViewport()
})
