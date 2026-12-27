import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const titles = (page: Page, name: string) => page.getByRole('region', { name, exact: true }).locator('.stop-title')
const place = (osm_id: number, name: string, lat: number, lng: number) => ({
  properties: { osm_type: 'N', osm_id, name, osm_key: 'tourism', osm_value: 'attraction' }, geometry: { coordinates: [lng, lat] },
})
const PLACES = [
  place(1, 'Belem Tower', 38.6916, -9.216), place(2, 'Castle', 38.7139, -9.1335),
  place(3, 'Monastery', 38.6979, -9.2068), place(4, 'Cathedral', 38.7098, -9.1326),
]

test('ideas are previewed, placed by area, undone and remembered', async ({ page }) => {
  await page.route('https://photon.komoot.io/**', (route) => {
    const text = new URL(route.request().url()).searchParams.get('q') ?? ''
    return route.fulfill({ json: { features: PLACES.filter((p) => p.properties.name === text) } })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Lisbon')
  await page.getByLabel('First day').fill('2027-05-12')
  await page.getByLabel('Last day').fill('2027-05-13')
  await page.getByRole('button', { name: 'Create trip' }).click()
  const search = page.getByRole('searchbox', { name: 'Add a place or an idea' })
  for (const { properties } of PLACES) {
    await search.fill(properties.name)
    await page.locator('.place-results').getByRole('button', { name: properties.name, exact: true }).click()
  }
  await search.fill('A fado night')
  await page.getByRole('button', { name: /without a location/ }).click()
  const ideas = ['Belem Tower', 'Castle', 'Monastery', 'Cathedral', 'A fado night']
  await expect(titles(page, 'Ideas')).toHaveText(ideas)

  await page.getByRole('button', { name: 'Plan my days', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Plan my days' })
  await expect(dialog.getByRole('region', { name: 'Stays in Ideas' })).toContainText('A fado nightNo location yet')
  await expect(dialog.getByText('From Ideas')).toHaveCount(4)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(titles(page, 'Ideas')).toHaveText(ideas)

  // When saving fails, all of it is taken back.
  await page.route('**/rpc/arrange_items', (route) => route.abort())
  await page.getByRole('button', { name: 'Plan my days', exact: true }).click()
  await dialog.getByRole('button', { name: 'Use this plan' }).click()
  await expect(page.getByText('That change was not saved')).toBeVisible()
  await expect(titles(page, 'Ideas')).toHaveText(ideas)
  await page.unroute('**/rpc/arrange_items')

  const apply = async () => {
    const saved = page.waitForResponse((r) => r.url().includes('arrange_items') && r.ok())
    await page.getByRole('button', { name: 'Plan my days', exact: true }).click()
    await dialog.getByRole('button', { name: 'Use this plan' }).click()
    await saved
  }
  await apply()
  await expect(page.getByText('4 stops placed on your days')).toBeVisible()
  const undone = page.waitForResponse((r) => r.url().includes('arrange_items') && r.ok())
  await page.getByRole('button', { name: 'Undo' }).click()
  await undone
  await expect(titles(page, 'Ideas')).toHaveText(ideas)
  await apply()
  await page.reload()
  await expect(titles(page, 'Ideas')).toHaveText(['A fado night'])
  const days = [await titles(page, 'Wednesday 12 May').allTextContents(), await titles(page, 'Thursday 13 May').allTextContents()]
  expect(days.map((d) => d.toSorted().join(', ')).toSorted()).toEqual(['Belem Tower, Monastery', 'Castle, Cathedral'])
})

test('a trip given a past year is pointed out, and can still be planned', async ({ page }) => {
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [PLACES[1]] } }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Thailand')
  await page.getByLabel('First day').fill('2025-02-22')
  await page.getByLabel('Last day').fill('2025-02-23')
  await expect(page.getByText('These dates are in the past. Check the year.')).toBeVisible()
  await page.getByRole('button', { name: 'Create trip' }).click()
  await page.getByRole('searchbox', { name: 'Add a place or an idea' }).fill('Castle')
  await page.locator('.place-results').getByRole('button', { name: 'Castle', exact: true }).click()
  await page.getByRole('button', { name: 'Plan my days', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Plan my days' })
  await expect(dialog.getByText('These dates are in the past (2025)')).toBeVisible()
  await expect(dialog.getByText('From Ideas')).toHaveCount(1)
  await expect(dialog.getByRole('button', { name: 'Use this plan' })).toBeEnabled()
})

test('the sunset of the example stays in the evening, and is shown as fixed', async ({ page }) => {
  await page.goto('/example')
  await page.getByRole('button', { name: 'Plan my days', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Plan my days' })
  const sunset = dialog.getByRole('listitem').filter({ hasText: 'Cabo da Roca at sunset' })
  await dialog.getByRole('checkbox', { name: /Also rearrange/ }).check()
  for (const pace of ['relaxed', 'normal', 'full']) {
    await dialog.getByLabel('Pace').selectOption(pace)
    await expect(sunset).toContainText('19:45')
    await expect(sunset).toContainText('Fixed time')
  }
  // An estimate says nothing of the kind.
  await expect(dialog.getByRole('listitem').filter({ hasText: 'Belém Tower' })).not.toContainText('Fixed time')
})

test('another pace says which stops moved, and where they were', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/example')
  await page.getByRole('button', { name: 'Plan my days', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Plan my days' })
  /** Each stop with its day and time. */
  const read = () => dialog.locator('.plan-day').evaluateAll((days) => Object.fromEntries(days.flatMap((d) => [...d.querySelectorAll('li')].map((li) =>
    [li.querySelector('span')?.textContent ?? '', { day: d.getAttribute('aria-label') ?? '', time: li.querySelector('time')?.textContent ?? '', was: li.querySelector('.stop-before')?.textContent ?? '' }]))))
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
  // Nothing to compare with yet.
  await expect(dialog.getByText(/compared with your last choice/)).toHaveCount(0)
  await dialog.getByRole('checkbox', { name: /Also rearrange/ }).check()
  let before = await read()
  for (const pace of ['relaxed', 'full', 'normal']) {
    await dialog.getByLabel('Pace').selectOption(pace)
    const now = await read()
    if (process.env.SHOT && pace === 'relaxed') {
      await dialog.locator('.stop-before').first().scrollIntoViewIfNeeded()
      await page.screenshot({ path: `${process.env.SHOT}/pace-${pace}.png` })
    }
    for (const [title, { day, time, was }] of Object.entries(now)) {
      const old = before[title]
      if (!old) expect(was, title).toBe('Was left in Ideas')
      else if (old.day !== day) expect(was, title).toBe(`Was ${old.day}, ${old.time}`)
      else if (Math.abs(minutes(old.time) - minutes(time)) >= 20) expect(was, title).toBe(`Was ${old.time}`)
      else if (Math.abs(minutes(old.time) - minutes(time)) <= 10) expect(was, title).toBe('')
    }
    before = now
  }
  await expect(dialog.getByText('No stop moved compared with your last choice.')).toBeVisible()
  await dialog.getByLabel('Pace').selectOption('relaxed')
  await expect(dialog.getByText('3 stops moved compared with your last choice.')).toBeVisible()
  await expect(dialog.getByRole('listitem').filter({ hasText: 'LX Factory' })).toContainText('Was 17:45')
  expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations.map((v) => v.id)).toEqual([])
  // The preview is gone once the plan is used.
  await dialog.getByRole('button', { name: 'Use this plan' }).click()
  await expect(page.getByText(/^Was /)).toHaveCount(0)
})
