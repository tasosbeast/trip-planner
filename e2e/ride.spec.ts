import AxeBuilder from '@axe-core/playwright'
import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const date = (days: number) => {
  const day = new Date()
  day.setDate(day.getDate() + days)
  return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}
/** Yesterday, so the sign-in never looks run out. */
const time = (clock: string) => new Date(`${date(-1)}T${clock}`)
const clock = (page: Page, at: string) => page.clock.setFixedTime(time(at))
const shot = async (page: Page, name: string) => {
  if (!process.env.SHOT) return
  await page.waitForTimeout(2000)
  await page.screenshot({ path: `${process.env.SHOT}/ride-${name}.png` })
}
const beAt = (page: Page, lng: number, lat = 38.697, accuracy = 8) => page.context().setGeolocation({ longitude: lng, latitude: lat, accuracy })

/** The usual compressed line, longitude and latitude in. */
function pack(points: [number, number][]) {
  const number = (value: number) => {
    let left = value < 0 ? -value * 2 - 1 : value * 2
    let text = ''
    while (left >= 32) { text += String.fromCharCode((32 | (left % 32)) + 63); left = Math.floor(left / 32) }
    return text + String.fromCharCode(left + 63)
  }
  let [x, y] = [0, 0]
  return points.map(([lng, lat]) => {
    const [nx, ny] = [Math.round(lng * 1e5), Math.round(lat * 1e5)]
    const text = number(ny - y) + number(nx - x)
    ;[x, y] = [nx, ny]
    return text
  }).join('')
}

/** A bus east along the river, with a stop about every 900 m from -9.21. */
const STOPS = ['Lg. Princesa', 'Pedrouços', 'Belém', 'Altinho'].map((name, i) => ({ name, lat: 38.697, lon: -9.21 + i * 0.01 }))
const MUSEUM = { lat: 38.6959, lng: -9.1795 }

async function services(page: Page) {
  const asked: string[] = []
  const service = { asked, isDown: false }
  await page.route('https://api.transitous.org/**', (route) => {
    const url = new URL(route.request().url())
    const from = url.searchParams.get('fromPlace') ?? ''
    // From the stop before it in the plan, this is the typical journey.
    const isLive = !from.startsWith('38.69,')
    if (isLive) asked.push(from)
    if (isLive && service.isDown) return route.abort()
    const iso = (minutes: number) => new Date(time('12:20:00').getTime() + minutes * 60_000).toISOString()
    const stops = STOPS.map((s, i) => ({ ...s, arrival: iso(i * 3), departure: iso(i * 3) }))
    return route.fulfill({ json: { itineraries: [{ duration: 1500, endTime: iso(15), legs: [
      { mode: 'WALK', duration: 300, from: stops[0], to: stops[0], legGeometry: { points: '', precision: 5 } },
      { mode: 'BUS', duration: 540, routeShortName: '728', headsign: 'Cais do Sodré', startTime: iso(0), from: stops[0], intermediateStops: stops.slice(1, -1), to: stops[3], legGeometry: { points: pack(STOPS.map((s) => [s.lon, s.lat])), precision: 5 } },
      { mode: 'WALK', duration: 300, from: stops[3], to: stops[3], legGeometry: { points: '', precision: 5 } },
    ] }] } })
  })
  await page.route('https://routing.openstreetmap.de/**', (route) => {
    const [from, to] = (/driving\/([^?]+)/.exec(route.request().url())?.[1] ?? '').split(';').map((p) => p.split(',').map(Number))
    return route.fulfill({ json: { code: 'Ok', waypoints: [{ distance: 1 }, { distance: 1 }], routes: [{ duration: 240, legs: [{ steps: [
      { name: 'Rua de Pedrouços', mode: 'walking', maneuver: { type: 'depart', bearing_before: 0, bearing_after: 0 }, geometry: { coordinates: [from, to] } },
    ] }] }] } })
  })
  return service
}

async function start(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Lisbon')
  await page.getByLabel('First day').fill(date(-1))
  await page.getByLabel('Last day').fill(date(1))
  await page.getByRole('button', { name: 'Create trip' }).click()
  await expect(page.getByRole('heading', { name: 'Lisbon', level: 1 })).toBeVisible()
  const trip = page.url().split('/').pop() ?? ''
  const stop = (position: number, title: string, lat: number, lng: number, at: string, mode: string | null) =>
    ({ id: randomUUID(), trip_id: trip, day_index: 0, position, title, type: 'sight', lat, lng, time: at, travel_mode: mode })
  const problem = await page.evaluate(async (rows) => {
    const { supabase } = await import(/* @vite-ignore */ `${location.origin}/src/lib/supabase.ts`)
    return (await supabase.from('items').insert(rows)).error?.message ?? null
  }, [stop(0, 'Belém Tower', 38.69, -9.216, '10:00', null), stop(1, 'MAAT museum', MUSEUM.lat, MUSEUM.lng, '13:00', 'bus')])
  expect(problem).toBeNull()
  await clock(page, '12:10:00')
  await page.goto(`/trips/${trip}/today`)
}

test('takes you there by bus, and counts the stops until you get off', async ({ page }) => {
  // A whole ride, with a pause for each picture when those are asked for.
  test.slow()
  await page.setViewportSize({ width: 375, height: 812 })
  await page.context().grantPermissions(['geolocation'])
  await beAt(page, -9.213)
  const service = await services(page)
  await start(page)
  await page.getByRole('region', { name: /^Next/ }).getByRole('link', { name: 'Start the ride' }).click()

  const next = page.getByRole('region', { name: 'What to do next' })
  await expect(next.getByRole('heading')).toHaveText('Go on to Lg. Princesa')
  await expect(next).toContainText('Then bus 728 towards Cais do Sodré at 12:20')
  expect(service.asked).toEqual(['38.697,-9.213'])
  await shot(page, 'walk')

  // The walk ends at the stop by itself.
  await beAt(page, -9.21005)
  await expect(next.getByRole('heading')).toHaveText('Towards Cais do Sodré')
  await expect(next).toContainText('Bus 728')
  // Credited once the line is on the map.
  await expect(page.getByRole('link', { name: 'Transitous' })).toBeAttached()
  await expect(next).toContainText('3 stops to Altinho, about 9 min.')
  await expect(next).toContainText('Leaves at 12:20 by the timetable.')
  await shot(page, 'wait')
  await clock(page, '12:23:00')
  await expect(next).toContainText('It should have left at 12:20.')

  await next.getByRole('button', { name: 'I’m on board' }).click()
  await expect(next).toContainText('3 stops left')
  await expect(next.getByRole('heading')).toHaveText('Next: Pedrouços')
  await clock(page, '12:29:00')
  await beAt(page, -9.195)
  await expect(next).toContainText('2 stops left')
  await expect(next.getByRole('heading')).toHaveText('Next: Belém')
  await expect(page.getByText('to Altinho, there about 12:34')).toBeVisible()
  await expect(next).not.toContainText('About')
  for (const [width, height] of [[375, 812], [320, 568], [1440, 900]] as const) {
    await page.setViewportSize({ width, height })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await expect(page.getByRole('link', { name: 'End' })).toBeInViewport({ ratio: 1 })
    await shot(page, `${width}`)
  }
  await page.setViewportSize({ width: 375, height: 812 })
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  // Closed by the phone, it goes on where it was. No position is kept for that.
  expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage }))).not.toMatch(/9\.195|9\.213|9\.21005/)
  await page.reload()
  await expect(next.getByRole('heading')).toHaveText('Next: Belém')

  // Without a position, the time goes on.
  await clock(page, '12:32:00')
  await expect(next).toContainText('this goes by the time')
  await expect(next).toContainText('Get off next')
  await expect(page.locator('.walk-you')).toHaveCount(0)
  await shot(page, 'guess')
  await beAt(page, -9.1804)
  await expect(next).toContainText('Get off now')
  await expect(next.getByRole('heading')).toHaveText('Altinho')
  await shot(page, 'off')
  await beAt(page, -9.17)
  await expect(next).toContainText('You seem to be away from this line')
  await expect(next.getByRole('button', { name: 'New way from here' })).toBeVisible()
  await beAt(page, -9.1803)
  await next.getByRole('button', { name: 'I got off' }).click()
  await expect(next.getByRole('heading')).toHaveText('Go on to MAAT museum')
  await beAt(page, MUSEUM.lng, MUSEUM.lat)
  await expect(next.getByRole('heading')).toHaveText('You are at MAAT museum')
  expect(service.asked).toHaveLength(1)
  await next.getByRole('link', { name: 'Back to today' }).click()
  await expect(page).toHaveURL(/\/today$/)
  expect(await page.evaluate(() => sessionStorage.getItem('ride'))).toBeNull()
})

test('without a position or an answer, the journey of the plan will do', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.context().grantPermissions([])
  const service = await services(page)
  service.isDown = true
  await start(page)
  await page.getByRole('link', { name: 'Start the ride' }).click()
  const next = page.getByRole('region', { name: 'What to do next' })
  await expect(next.getByRole('heading')).toHaveText('Your location is turned off for this site')
  await shot(page, 'blocked')
  await page.context().grantPermissions(['geolocation'])
  await beAt(page, -9.213)
  await next.getByRole('button', { name: 'Try again' }).click()
  await expect(next.getByRole('heading')).toHaveText('The timetables are not answering')
  await next.getByRole('button', { name: 'Use the one in the plan' }).click()
  await next.getByRole('button', { name: 'I’m at the stop' }).click()
  await expect(next).toContainText('From your plan. Look at the stop for when it leaves.')
  // Moving along the line is enough to be on board.
  await clock(page, '12:21:00')
  await beAt(page, -9.205)
  await expect(next).toContainText('3 stops left')
  await page.getByRole('link', { name: 'End' }).click()
  await expect(page).toHaveURL(/\/today$/)
})
