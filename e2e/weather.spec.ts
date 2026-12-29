import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const shot = async (page: Page, name: string) => { if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/weather-${name}.png` }) }
const inDays = (days: number) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** Answers in place of the real service, and keeps what was asked. */
async function answer(page: Page) {
  const asked: URL[] = []
  await page.route('https://*.open-meteo.com/**', (route) => {
    const url = new URL(route.request().url())
    asked.push(url)
    const isForecast = url.hostname.startsWith('api.')
    const time = isForecast ? Array.from({ length: 16 }, (_, i) => inDays(i)) : ['2026-05-10', '2026-05-11']
    return route.fulfill({ json: { daily: {
      time,
      temperature_2m_min: time.map(() => 12.4),
      temperature_2m_max: time.map(() => 23.6),
      ...(isForecast ? { weather_code: time.map((_, i) => [61, 0, 95][i % 3]), precipitation_probability_max: time.map((_, i) => [70, 0, 90][i % 3]) } : { precipitation_sum: [0, 4] }),
    } } })
  })
  return asked
}

test('a trip far ahead shows the usual weather once, and sends only an area', async ({ page }) => {
  const asked = await answer(page)
  await page.goto('/example')
  const first = page.getByRole('region', { name: /Wednesday 12 May/ })
  const line = first.getByRole('button', { name: 'Usually 12 to 24°, rain 5 days in 10' })
  const card = page.getByRole('img', { name: 'Usually 12 to 24° at this time of year, rain on about 5 days in 10' })
  await expect(line).toHaveCount(1)
  await expect(card).toHaveCount(0)
  await line.click()
  await expect(line).toHaveAttribute('aria-expanded', 'true')
  await expect(card).toHaveCount(1)
  await expect(page.getByRole('link', { name: 'Open-Meteo' })).toBeVisible()
  expect(asked).toHaveLength(5)
  expect(new Set(asked.map((u) => `${u.searchParams.get('latitude')} ${u.searchParams.get('longitude')}`))).toEqual(new Set(['38.7 -9.1']))
  await shot(page, 'typical')
  expect((await new AxeBuilder({ page }).include('.plan-panel').analyze()).violations.map((v) => v.id)).toEqual([])
})

test('a trip that is near shows a forecast on each day, and the packing list suits it', async ({ page }) => {
  await answer(page)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [
    { type: 'Feature', geometry: { type: 'Point', coordinates: [-9.1335, 38.7139] }, properties: { name: 'Castle', city: 'Lisbon', country: 'Portugal', osm_key: 'historic', osm_value: 'castle', osm_type: 'W', osm_id: 1 } },
  ] } }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Nora')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Soon')
  await page.getByLabel('First day').fill(inDays(0))
  await page.getByLabel('Last day').fill(inDays(2))
  await page.getByRole('button', { name: 'Create trip' }).click()
  await page.getByRole('button', { name: /^Add a stop to/ }).first().click()
  await page.getByRole('searchbox', { name: 'Add a place or an idea' }).fill('Castle')
  await page.getByRole('button', { name: /Castle.*Lisbon/ }).click()
  for (const [short, name] of [
    ['Light rain, 12 to 24°, 70% rain', 'Light rain, 12 to 24°, 70% chance of rain'], ['Clear sky, 12 to 24°', 'Clear sky, 12 to 24°'],
    ['Thunderstorm, 12 to 24°, 90% rain', 'Thunderstorm, 12 to 24°, 90% chance of rain'],
  ] as const) {
    await page.getByRole('button', { name: short, exact: true }).click()
    await expect(page.getByRole('img', { name, exact: true })).toBeVisible()
  }
  expect((await new AxeBuilder({ page }).include('.weather').analyze()).violations.map((v) => v.id)).toEqual([])
  await page.getByRole('img', { name: 'Clear sky, 12 to 24°' }).scrollIntoViewIfNeeded()
  await shot(page, 'forecast')

  await page.getByRole('button', { name: 'More about this trip' }).click()
  await page.getByRole('link', { name: 'Packing list' }).click()
  await expect(page.getByRole('img', { name: 'Expect 12 to 24°, with some rain.' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add Rain jacket' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add Warm jacket' })).toHaveCount(0)
  await shot(page, 'packing')

  await page.goto(page.url().replace(/packing$/, 'today'))
  await expect(page.getByRole('img', { name: 'Light rain, 12 to 24°, 70% chance of rain' })).toBeVisible()
  await shot(page, 'today')
})

test('the plan works as usual when there is no weather', async ({ page }) => {
  await page.route('https://*.open-meteo.com/**', (route) => route.fulfill({ status: 503, body: '' }))
  await page.goto('/example')
  await expect(page.getByRole('region', { name: /Wednesday 12 May/ }).getByText('São Jorge Castle')).toBeVisible()
  await expect(page.locator('.weather, .weather-line, .weather-credit')).toHaveCount(0)
})
