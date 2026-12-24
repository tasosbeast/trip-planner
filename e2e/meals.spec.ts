import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const day = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const place = (osm_id: number, name: string, lat: number) => ({
  properties: { osm_type: 'N', osm_id, name, city: 'Lisbon', osm_key: 'amenity', osm_value: 'restaurant' },
  geometry: { coordinates: [-9.1364, lat] },
})

test('a missing dinner is offered nearby places, nearest first, and lands on the line', async ({ page }) => {
  const asked: URL[] = []
  await page.route('https://photon.komoot.io/reverse**', (route) => {
    asked.push(new URL(route.request().url()))
    return route.fulfill({ json: { features: [place(1, 'Far Grill', 38.713), place(2, 'Corner Tavern', 38.708)] } })
  })
  await page.goto('/example')
  const wednesday = day(page, 'Wednesday 12 May')
  await expect(wednesday.getByText('No place for lunch yet')).toHaveCount(0)
  await wednesday.getByRole('button', { name: 'Find a place for dinner' }).click()
  const finder = page.getByRole('dialog', { name: 'Find a place for dinner' })
  await expect(finder.getByRole('heading', { name: 'Near Praça do Comércio' })).toBeVisible()
  await expect(finder.locator('.food-pick > span')).toHaveText(['Corner Tavern', 'Far Grill'])
  await expect(finder.getByRole('link', { name: 'Reviews of Corner Tavern' })).toHaveAttribute('href', /google\.com\/maps\/search/)
  // Only a rounded position is sent.
  expect(asked[0]?.searchParams.get('lat')).toBe('38.708')
  await finder.getByRole('button', { name: /Corner Tavern/ }).click()
  await expect(wednesday.locator('.stop-title')).toHaveText(['São Jorge Castle', 'Miradouro da Graça', 'Lunch in Alfama', 'Praça do Comércio', 'Corner Tavern'])
  await expect(wednesday.getByText('20:00')).toBeVisible()
  await expect(wednesday.getByLabel('How you get to Corner Tavern')).toHaveValue('walk')
  await expect(wednesday.getByText(/No place for/)).toHaveCount(0)
  // The flight home leaves before dinner.
  await expect(day(page, 'Saturday 15 May').getByText(/No place for/)).toHaveCount(0)
})

test('lunch goes in the middle of the day, by name when the service is down', async ({ page }) => {
  await page.route('https://photon.komoot.io/**', (route) => route.abort())
  await page.goto('/example')
  const friday = day(page, 'Friday 14 May')
  await friday.getByRole('button', { name: 'Find a place for lunch' }).click()
  const finder = page.getByRole('dialog', { name: 'Find a place for lunch' })
  await expect(finder.getByText('Nearby places are not loading')).toBeVisible()
  await finder.getByLabel('Somewhere else').fill('Picnic')
  await finder.getByRole('button', { name: 'Add “Picnic” without a location' }).click()
  await expect(friday.locator('.stop-title')).toHaveText(['Rossio station', 'Pena Palace', 'Quinta da Regaleira', 'Picnic', 'Cabo da Roca at sunset'])
  await friday.getByRole('button', { name: 'Not needed: dinner' }).click()
  await expect(friday.getByText(/No place for/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(friday.getByText('No place for dinner yet')).toBeVisible()
})

test('a food idea can fill a meal, and "not needed" is remembered', async ({ page }) => {
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [place(3, 'Idea Bistro', 38.71)] } }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Lisbon')
  await page.getByLabel('First day').fill('2027-05-12')
  await page.getByLabel('Last day').fill('2027-05-12')
  await page.getByRole('button', { name: 'Create trip' }).click()
  const wednesday = day(page, 'Wednesday 12 May')
  await expect(wednesday.getByText(/No place for/)).toHaveCount(0)

  const search = page.getByRole('searchbox', { name: 'Add a place or an idea' })
  await search.fill('bistro')
  await page.getByRole('button', { name: /Idea Bistro/ }).click()
  await page.getByRole('button', { name: 'Add a stop to Wednesday 12 May' }).click()
  await search.fill('Castle')
  await page.getByRole('button', { name: /without a location/ }).click()
  await wednesday.getByRole('button', { name: 'Find a place for lunch' }).click()
  const moved = page.waitForResponse((r) => r.url().includes('move_item') && r.ok())
  await page.getByRole('dialog').getByRole('button', { name: /Idea Bistro/ }).click()
  await moved
  const saved = page.waitForResponse((r) => r.url().includes('skipped_meals') && r.request().method() === 'POST' && r.ok())
  await wednesday.getByRole('button', { name: 'Not needed: dinner' }).click()
  await saved
  await page.reload()
  await expect(wednesday.locator('.stop-title')).toHaveText(['Castle', 'Idea Bistro'])
  await expect(wednesday.getByText('13:30')).toBeVisible()
  await expect(wednesday.getByText(/No place for/)).toHaveCount(0)

  await wednesday.getByRole('button', { name: /Idea Bistro/ }).click()
  await wednesday.getByRole('button', { name: /^More for/ }).click()
  await wednesday.getByRole('button', { name: 'Remove' }).click()
  await expect(wednesday.getByText('No place for lunch yet')).toBeVisible()
  await page.route('**/rest/v1/skipped_meals*', (route) => route.request().method() === 'POST' ? route.abort() : route.continue())
  await wednesday.getByRole('button', { name: 'Not needed: lunch' }).click()
  await expect(page.getByText('That change was not saved')).toBeVisible()
  await expect(wednesday.getByText('No place for lunch yet')).toBeVisible()
})

test('in a saved trip, a suggestion and an undone removal keep their place in the day', async ({ page }) => {
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [place(4, 'Corner Tavern', 38.708)] } }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Lisbon')
  await page.getByLabel('First day').fill('2027-05-12')
  await page.getByLabel('Last day').fill('2027-05-12')
  await page.getByRole('button', { name: 'Create trip' }).click()
  const wednesday = day(page, 'Wednesday 12 May')
  await page.getByRole('button', { name: 'Add a stop to Wednesday 12 May' }).click()
  const search = page.getByRole('searchbox', { name: 'Add a place or an idea' })
  await search.fill('tavern')
  await page.getByRole('button', { name: /Corner Tavern/ }).click()
  await wednesday.getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Castle')
  await page.getByLabel('Kind').selectOption('sight')
  await page.getByRole('button', { name: 'Save stop' }).click()
  for (const name of ['Museum', 'Gallery', 'Sunset']) {
    await search.fill(name)
    await page.getByRole('button', { name: /without a location/ }).click()
  }
  const order = ['Castle', 'Museum', 'Gallery', 'Corner Tavern', 'Sunset']
  let moves = 0
  page.on('response', (r) => { if (r.url().includes('move_item') && r.ok()) moves++ })
  await wednesday.getByRole('button', { name: 'Find a place for lunch' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Corner Tavern/ }).click()
  await expect(wednesday.locator('.stop-title')).toHaveText(order)
  await wednesday.getByRole('button', { name: /^More for/ }).click()
  await wednesday.getByRole('button', { name: 'Remove' }).click()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => moves).toBe(2)
  await expect(wednesday.locator('.stop-title')).toHaveText(order)
  await page.reload()
  await expect(wednesday.locator('.stop-title')).toHaveText(order)
})
