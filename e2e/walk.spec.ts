import AxeBuilder from '@axe-core/playwright'
import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const date = (days: number) => {
  const day = new Date()
  day.setDate(day.getDate() + days)
  return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}
/** Yesterday, so the sign-in never looks run out. */
const clock = (page: Page, time: string) => page.clock.setFixedTime(new Date(`${date(-1)}T${time}`))
const shot = async (page: Page, name: string) => {
  if (!process.env.SHOT) return
  await page.waitForTimeout(2500)
  await page.screenshot({ path: `${process.env.SHOT}/walk-${name}.png` })
}

/** From the monastery west along the garden, then left down to the tower. */
const CORNER: [number, number] = [-9.216, 38.6979]
const TOWER: [number, number] = [-9.216, 38.6916]
const START: [number, number] = [-9.2068, 38.6979]
const step = (type: string, before: number, after: number, name: string, coordinates: number[][]) =>
  ({ name, mode: 'walking', maneuver: { type, bearing_before: before, bearing_after: after }, geometry: { coordinates } })

/** Answers for the route service with a way from wherever it is asked, and keeps the questions. */
async function routeService(page: Page) {
  const asked: string[] = []
  const service = { asked, isDown: false }
  await page.route('https://routing.openstreetmap.de/**', (route) => {
    const url = route.request().url()
    if (!url.includes('steps=true')) return route.fulfill({ json: { code: 'NoRoute' } })
    asked.push(url)
    if (service.isDown) return route.abort()
    const from = (/driving\/([^;]+);/.exec(url)?.[1] ?? '').split(',').map(Number)
    return route.fulfill({ json: {
      code: 'Ok', waypoints: [{ distance: 2 }, { distance: 5 }],
      routes: [{ duration: 1080, legs: [{ steps: [
        step('depart', 0, 270, 'Praça do Império', [from, CORNER]),
        step('turn', 270, 180, 'Avenida Brasília', [CORNER, TOWER]),
        step('arrive', 180, 0, '', [TOWER, TOWER]),
      ] }] }],
    } })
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
  const stop = (position: number, title: string, [lng, lat]: [number, number], time: string, mode: string | null) =>
    ({ id: randomUUID(), trip_id: trip, day_index: 0, position, title, type: 'sight', lat, lng, time, travel_mode: mode })
  const items = [stop(0, 'Jerónimos Monastery', START, '09:30', null), stop(1, 'Belém Tower', TOWER, '12:30', 'walk'), stop(2, 'MAAT museum', [-9.1949, 38.6959], '16:00', 'bus')]
  const problem = await page.evaluate(async (rows) => {
    const { supabase } = await import(/* @vite-ignore */ `${location.origin}/src/lib/supabase.ts`)
    return (await supabase.from('items').insert(rows)).error?.message ?? null
  }, items)
  expect(problem).toBeNull()
  await clock(page, '12:00:00')
  await page.goto(`/trips/${trip}/today`)
  return trip
}
const beAt = (page: Page, [longitude, latitude]: [number, number], accuracy = 8) => page.context().setGeolocation({ longitude, latitude, accuracy })

test('walks you to the next stop, turn by turn, and finds a new way when you leave it', async ({ page }) => {
  // A whole walk, with a pause for each picture when those are asked for.
  test.slow()
  await page.setViewportSize({ width: 375, height: 812 })
  await page.context().grantPermissions(['geolocation'])
  await beAt(page, START)
  const service = await routeService(page)
  await start(page)
  await page.getByRole('region', { name: /^Next/ }).getByRole('link', { name: 'Start walking' }).click()

  const next = page.getByRole('region', { name: 'What to do next' })
  await expect(next.getByRole('heading')).toHaveText('Turn left onto Avenida Brasília')
  await expect(next).toContainText('800 m')
  // Credited once the way is on the map.
  await expect(page.getByRole('link', { name: 'FOSSGIS' })).toBeAttached()
  await expect(next).toContainText('Start along Praça do Império')
  await expect(page.getByText('1.5 km, there about 12:18')).toBeVisible()
  await shot(page, 'start')
  await page.getByRole('button', { name: 'Whole way' }).click()
  await shot(page, 'whole')
  await page.getByRole('button', { name: 'Follow me' }).click()
  for (const [width, height] of [[375, 812], [320, 568], [1440, 900]] as const) {
    await page.setViewportSize({ width, height })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await expect(page.getByRole('link', { name: 'End' })).toBeInViewport({ ratio: 1 })
    const [credit, words] = [await page.locator('.walk .maplibregl-ctrl-attrib').boundingBox(), await page.locator('.walk-bottom').boundingBox()]
    expect((credit?.y ?? 0) + (credit?.height ?? 0)).toBeLessThanOrEqual(words?.y ?? 0)
    await shot(page, `${width}`)
  }
  await page.setViewportSize({ width: 375, height: 812 })
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  await beAt(page, [-9.2149, 38.6979])
  await expect(next).toContainText('100 m')
  await beAt(page, [-9.21595, 38.6979])
  await expect(next).toContainText('Now')
  await shot(page, 'turn')
  await beAt(page, [-9.216, 38.6965])
  await expect(next.getByRole('heading')).toHaveText('Go on to Belém Tower')
  expect(service.asked).toHaveLength(1)

  // Off the way: one position is not enough, and a service that is down leaves the old way.
  service.isDown = true
  await clock(page, '12:12:00')
  await beAt(page, [-9.2185, 38.696])
  await clock(page, '12:12:05')
  await beAt(page, [-9.2186, 38.696])
  await page.waitForTimeout(300)
  expect(service.asked).toHaveLength(1)
  await clock(page, '12:12:10')
  await beAt(page, [-9.2187, 38.696])
  await expect(next).toContainText('a new one could not load')
  await expect(next.getByRole('heading')).toHaveText('Go on to Belém Tower')
  await shot(page, 'off')
  service.isDown = false
  await clock(page, '12:13:20')
  await beAt(page, [-9.2188, 38.696])
  await expect(next).not.toContainText('You left the way')
  expect(service.asked).toHaveLength(3)
  expect(service.asked[2]).toContain('-9.21880,38.69600;-9.21600,38.69160')

  await beAt(page, [-9.21601, 38.69165])
  await expect(next.getByRole('heading')).toHaveText('You are at Belém Tower')
  await shot(page, 'there')
  // Nothing about where you were is kept on the device.
  const kept = () => page.evaluate(async () => {
    const { get } = await import(/* @vite-ignore */ `${location.origin}/node_modules/.vite/deps/idb-keyval.js`)
    return JSON.stringify([await get('trip-planner'), { ...localStorage }, { ...sessionStorage }])
  })
  // The trip is, a moment after it was read.
  await expect.poll(kept).toContain('Belém Tower')
  expect(await kept()).not.toMatch(/9\.2188|9\.2187|9\.21595/)
  await next.getByRole('link', { name: 'Back to today' }).click()
  await expect(page).toHaveURL(/\/today$/)
})

test('says why when it cannot start, and asks the service nothing', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.context().grantPermissions([])
  const service = await routeService(page)
  await start(page)
  await page.getByRole('link', { name: 'Start walking' }).click()
  const next = page.getByRole('region', { name: 'What to do next' })
  await expect(next.getByRole('heading')).toHaveText('Your location is turned off for this site')
  await shot(page, 'blocked')
  await page.context().grantPermissions(['geolocation'])
  await beAt(page, START, 900)
  await next.getByRole('button', { name: 'Try again' }).click()
  await expect(next.getByRole('heading')).toHaveText('Your position is not exact enough yet')
  await beAt(page, [23.73, 37.98], 900)
  await expect(next.getByRole('heading')).toHaveText('Belém Tower is too far to walk')
  await expect(next.getByRole('link', { name: 'Google Maps' })).toHaveAttribute('href', /travelmode=walking/)
  expect(service.asked).toHaveLength(0)
  await page.getByRole('link', { name: 'End' }).click()
  await expect(page).toHaveURL(/\/today$/)

  // The plan thinks you are there. You may not be.
  await clock(page, '12:40:00')
  await page.reload()
  await page.getByRole('link', { name: 'Not there yet? Walk there' }).click()
  await expect(page).toHaveURL(/\/walk\//)
})
