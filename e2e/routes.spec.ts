import AxeBuilder from '@axe-core/playwright'
import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const day = (page: Page) => page.getByRole('region', { name: /Wednesday 12 May/ })

test('walking, cycling and driving follow the roads, and can be compared', async ({ page }) => {
  const minutes = { foot: 21, bike: 9, car: 4 }
  await page.route('https://routing.openstreetmap.de/**', (route) => {
    const [, profile = 'foot', points = ''] = /routed-(\w+)\/route\/v1\/driving\/([^?]+)/.exec(route.request().url()) ?? []
    const line = points.split(';').map((p) => p.split(',').map(Number))
    return route.fulfill({ json: { code: 'Ok', waypoints: [{ distance: 1 }, { distance: 1 }], routes: [{ distance: 1700, duration: minutes[profile as 'foot'] * 60, geometry: { coordinates: line } }] } })
  })
  await page.goto('/example')
  const way = day(page).getByRole('button', { name: /ways to get to Miradouro da Graça/ })
  await expect(way).toHaveText('about 21 min')
  await expect(day(page).getByText('1.7 km').first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Fix the map' })).toBeAttached()

  await way.click()
  const dialog = page.getByRole('dialog', { name: 'Ways to get there' })
  await expect(dialog.getByRole('heading', { name: 'São Jorge Castle to Miradouro da Graça' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: /Walk about 21 min/ })).toHaveAttribute('aria-pressed', 'true')
  // Parking is added to the drive, and traffic is not known.
  await dialog.getByRole('button', { name: /Car about 7 min/ }).click()
  await expect(dialog).toHaveCount(0)
  await expect(way).toHaveText('about 7 min')
  await expect(page.getByLabel('How you get to Miradouro da Graça')).toHaveValue('car')
})

test('the menu of transport has the times, and leads to all ways', async ({ page }) => {
  await page.goto('/example')
  const menu = day(page).getByLabel('How you get to Miradouro da Graça')
  await expect(menu).toBeVisible()
  const choices = await menu.locator('option').allTextContents()
  // The one you chose has its time next to it, and nobody knows here whether there is a metro.
  expect(choices).toContain('Walk')
  expect(choices).toContain('Metro')
  for (const mode of ['Bike', 'Car', 'Taxi']) expect(choices.find((c) => c.startsWith(mode))).toMatch(/, about \d+ min$/)
  await menu.selectOption('Compare all ways…')
  await expect(page.getByRole('dialog', { name: 'Ways to get there' })).toBeVisible()
  await expect(menu).toHaveValue('walk')
})

test('when routes do not load, times are estimates', async ({ page }) => {
  await page.goto('/example')
  await expect(day(page).getByRole('button', { name: /ways to get to Miradouro da Graça/ })).toHaveAttribute('title', /^Estimated from the distance/)
})

test('choosing a stop brings out the way to it', async ({ page }) => {
  await page.goto('/example')
  const badge = (name: RegExp) => page.locator('.maplibregl-marker', { has: page.getByRole('img', { name }) })
  await page.getByRole('button', { name: 'Friday 14 May', exact: true }).click()
  await expect(badge(/^Train/)).toBeVisible()
  await expect(badge(/^Train/)).not.toHaveClass(/is-quiet/)
  await page.locator('.plan-panel .stop', { hasText: 'Cabo da Roca' }).click()
  await expect(badge(/^Train/)).toHaveClass(/is-quiet/)
  // Choosing it again goes back to the overview.
  await page.locator('.plan-panel .stop', { hasText: 'Cabo da Roca' }).click()
  await expect(badge(/^Train/)).not.toHaveClass(/is-quiet/)
  await page.locator('.plan-panel .stop', { hasText: 'Cabo da Roca' }).click()
  // From far away its badge would be too small to show.
  await expect(page.locator('.maplibregl-marker:not([hidden]):not(.is-quiet)', { has: page.getByRole('img', { name: /^Taxi/ }) })).toBeVisible()
})

test('the first day starts at the airport, the last one ends there, and how you travel is kept', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Where to first?' })).toBeVisible()
  const id = await page.evaluate(async () => {
    const path = '/src/lib/supabase.ts'
    const { supabase } = await import(path) as typeof import('../src/lib/supabase')
    const { data } = await supabase.rpc('create_trip', { name: 'Bangkok', start_date: '2027-02-22', end_date: '2027-02-23', currency: 'EUR' })
    const trip_id = (data as { id: string }).id
    const flight = { trip_id, kind: 'flight' }
    const [athens, bangkok] = [[37.94, 23.94], [13.69, 100.75]] as const
    const results = await Promise.all([
      supabase.from('items').insert([
        { trip_id, type: 'sight', title: 'Grand Palace', day_index: 0, position: 0, lat: 13.75, lng: 100.49 },
        { trip_id, type: 'sight', title: 'Wat Arun', day_index: 1, position: 0, lat: 13.744, lng: 100.489 },
      ]),
      supabase.from('bookings').insert([
        { ...flight, title: 'Out', start_date: '2027-02-22', end_date: '2027-02-22', from_lat: athens[0], from_lng: athens[1], to_lat: bangkok[0], to_lng: bangkok[1], to_place: 'Bangkok (BKK)' },
        { ...flight, title: 'Home', start_date: '2027-02-23', end_date: '2027-02-23', from_lat: bangkok[0], from_lng: bangkok[1], from_place: 'Bangkok (BKK)', to_lat: athens[0], to_lng: athens[1] },
      ]),
    ])
    const error = results.find((r) => r.error)?.error
    if (error) throw new Error(error.message)
    return trip_id
  })
  await page.goto(`/trips/${id}`)
  const first = page.getByRole('region', { name: /Monday 22 February/ })
  const last = page.getByRole('region', { name: /Tuesday 23 February/ })
  await expect(first.getByRole('button', { name: 'Bangkok (BKK)', exact: true })).toBeVisible()
  await first.getByLabel('How you get to Grand Palace').selectOption('taxi')
  await expect(first.getByRole('button', { name: /^about .* ways to get to Grand Palace/ })).toBeVisible()

  // A choice that cannot be saved goes back, and says so.
  await page.route('**/rest/v1/bookings*', (route) => (route.request().method() === 'PATCH' ? route.abort() : route.continue()))
  const leaving = last.getByLabel('How you get to Bangkok (BKK)')
  await leaving.selectOption('car')
  await expect(page.getByText('How you get there was not saved. Try again.')).toBeVisible()
  await expect(leaving).toHaveValue('')
  await page.unroute('**/rest/v1/bookings*')

  const saved = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/bookings'))
  await last.getByRole('button', { name: /ways to get to Bangkok/ }).click()
  await page.getByRole('dialog', { name: 'Ways to get there' }).getByRole('button', { name: /^Car/ }).click()
  await saved
  await page.reload()
  await expect(leaving).toHaveValue('car')
  await expect(first.getByLabel('How you get to Grand Palace')).toHaveValue('taxi')
})

test('public transport shows which lines to take, and can be compared', async ({ page }) => {
  const asked: string[] = []
  await page.route('https://api.transitous.org/**', (route) => {
    const url = new URL(route.request().url())
    asked.push(url.search)
    const place = (name: string, lat = 38.7, lon = -9.2) => ({ name, lat, lon, arrival: '2027-01-04T11:05:00Z', departure: '2027-01-04T11:00:00Z' })
    const leg = (mode: string, minutes: number, routeShortName?: string) => ({
      mode, duration: minutes * 60, routeShortName, from: place('Lg. Princesa'), to: place('Altinho'), intermediateStops: [place('Pedrouços', 38.698, -9.21), place('Belém', 38.697, -9.2)],
      legGeometry: { points: '_p~iF~ps|U_ulLnnqC_mqNvxq`@', precision: 5 },
    })
    return route.fulfill({ json: { itineraries: [
      { duration: 22 * 60, legs: [leg('WALK', 9), leg('BUS', 8, '15E'), leg('WALK', 5)] },
      { duration: 31 * 60, legs: [leg('WALK', 6), leg('SUBURBAN', 20, 'L7'), leg('WALK', 5)] },
    ] } })
  })
  await page.goto('/example')
  const thursday = page.getByRole('region', { name: /Thursday 13 May/ })
  const way = thursday.getByRole('button', { name: /ways to get to MAAT museum/ })
  await expect(way).toHaveText('about 22 min', { timeout: 15_000 })
  await expect(page.getByRole('link', { name: 'Transitous' })).toBeAttached()

  await thursday.locator('.stop', { hasText: 'MAAT museum' }).click()
  const steps = page.getByRole('list', { name: 'Steps to MAAT museum' })
  await expect(steps.locator(':scope > li')).toHaveCount(3)
  await expect(steps).toContainText('Bus 15E from Lg. Princesa to Altinho')
  await steps.getByText('3 stops, 8 min').click()
  await expect(steps.getByRole('list', { name: 'Stops of bus 15E' }).getByRole('listitem')).toHaveText(['Lg. Princesa', 'Pedrouços', 'Belém', 'Altinho'])
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/ride-stops.png` })
  await expect(page.getByRole('img', { name: /^Bus 15E, about 22 min/ })).toBeAttached()

  await way.click()
  const dialog = page.getByRole('dialog', { name: 'Ways to get there' })
  await expect(dialog.getByRole('button', { name: /Bus about 22 min/ })).toHaveAttribute('aria-pressed', 'true')
  const { violations } = await new AxeBuilder({ page }).include('dialog').analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await dialog.getByRole('button', { name: /about 31 min/ }).click()
  await expect(dialog).toHaveCount(0)
  await expect(way).toHaveText('about 31 min', { timeout: 15_000 })
  await expect(steps).toContainText('L7')
  // Nothing but the two places and a time leaves the device.
  expect(asked.every((q) => !/MAAT|Lisbon/i.test(q))).toBe(true)
})
