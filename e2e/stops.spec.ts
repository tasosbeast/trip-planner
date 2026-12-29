import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const tower = {
  type: 'Feature',
  properties: { osm_type: 'W', osm_id: 1, name: 'Tower of Belém', city: 'Lisbon', country: 'Portugal', osm_key: 'tourism', osm_value: 'attraction' },
  geometry: { type: 'Point', coordinates: [-9.2159, 38.6916] },
}
// The real service is shared and free, so tests answer for it.
const answerSearch = (page: Page) =>
  page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [tower] } }))

const day = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const titles = (page: Page, name: string) => day(page, name).locator('.stop-title')
const search = (page: Page) => page.getByRole('searchbox', { name: 'Add a place or an idea' })

test('find a place, choose transport, edit, move and undo a removal', async ({ page }) => {
  await answerSearch(page)
  await page.goto('/example')
  await page.getByRole('button', { name: 'Add a stop to Saturday 15 May' }).click()
  const box = page.getByRole('searchbox', { name: 'Add a place to Saturday 15 May' })
  await expect(box).toBeFocused()
  await box.fill('belem')
  await page.getByRole('button', { name: /Tower of Belém/ }).first().click()
  await expect(titles(page, 'Saturday 15 May')).toHaveText(['Gulbenkian Museum', 'Time Out Market', 'Tower of Belém'])

  const saturday = day(page, 'Saturday 15 May')
  await saturday.getByLabel('How you get to Tower of Belém').selectOption('ferry')
  await expect(saturday.getByLabel('How you get to Tower of Belém')).toHaveValue('ferry')

  await saturday.getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('textbox', { name: 'Time' }).fill('17:30')
  await page.getByRole('textbox', { name: /Cost/ }).fill('12,50')
  await page.getByRole('textbox', { name: 'Link' }).fill('javascript:alert(1)')
  await page.getByRole('button', { name: 'Save stop' }).click()
  await expect(page.getByRole('alert')).toContainText('must be a web address')
  await page.getByRole('textbox', { name: 'Link' }).fill('torrebelem.gov.pt')
  await page.getByRole('button', { name: 'Save stop' }).click()
  await expect(saturday.getByText('17:30')).toBeVisible()
  await saturday.getByRole('button', { name: /^More for/ }).click()
  await expect(saturday.getByRole('link', { name: 'Website' })).toHaveAttribute('href', 'https://torrebelem.gov.pt/')

  await saturday.getByRole('button', { name: 'Earlier' }).click()
  await expect(titles(page, 'Saturday 15 May')).toHaveText(['Gulbenkian Museum', 'Tower of Belém', 'Time Out Market'])
  await saturday.getByRole('button', { name: 'Remove' }).click()
  await expect(titles(page, 'Saturday 15 May')).toHaveCount(2)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(titles(page, 'Saturday 15 May')).toHaveText(['Gulbenkian Museum', 'Tower of Belém', 'Time Out Market'])

  await saturday.getByRole('button', { name: /^More for/ }).click()
  await saturday.getByLabel('Move Tower of Belém to').selectOption('Ideas')
  await expect(titles(page, 'Ideas')).toHaveText(['Oceanário', 'LX Factory', 'A fado night somewhere', 'Tower of Belém'])
  await expect(page.getByRole('button', { name: /^Tower of Belém/ }).first()).toBeFocused()
})

test('drag a stop within a day and to another day', async ({ page }) => {
  // Tall enough to show both ends of each drag.
  await page.setViewportSize({ width: 1280, height: 1100 })
  await page.goto('/example')
  // `marked` is the stop the drop line appears above, which is what a person watches for.
  const drag = async (from: string, to: string, below: boolean, marked: string) => {
    const source = page.locator('.stop', { hasText: from })
    const target = page.locator('.stop', { hasText: to })
    await target.scrollIntoViewIfNeeded()
    const a = (await source.boundingBox())!
    const b = (await target.boundingBox())!
    await page.mouse.move(a.x + 80, a.y + a.height / 2)
    await page.mouse.down()
    await page.mouse.move(a.x + 90, a.y + a.height / 2 + 12, { steps: 4 })
    await page.mouse.move(b.x + 80, b.y + (below ? b.height - 3 : 3), { steps: 12 })
    // The list may scroll by itself near its edge, so aim again at where the target is now.
    const now = (await target.boundingBox())!
    await page.mouse.move(now.x + 82, now.y + (below ? now.height - 3 : 3), { steps: 3 })
    await expect(page.locator('.drop-before .stop-title')).toHaveText(marked)
    await page.mouse.up()
  }
  await drag('Lunch in Alfama', 'Miradouro da Graça', false, 'Miradouro da Graça')
  await expect(titles(page, 'Wednesday 12 May')).toHaveText(['São Jorge Castle', 'Lunch in Alfama', 'Miradouro da Graça', 'Praça do Comércio'])
  await drag('Praça do Comércio', 'Jerónimos Monastery', true, 'Pastéis de Belém')
  await expect(titles(page, 'Wednesday 12 May')).toHaveCount(3)
  await expect(titles(page, 'Thursday 13 May')).toHaveText(['Jerónimos Monastery', 'Praça do Comércio', 'Pastéis de Belém', 'Belém Tower', 'MAAT museum'])
})

test('when search is down, a stop can still be typed or pinned', async ({ page }) => {
  await page.route('https://photon.komoot.io/**', (route) => route.abort())
  await page.goto('/example')
  await search(page).fill('Secret beach')
  await expect(page.getByText('Place search is not answering')).toBeVisible()
  await page.getByRole('button', { name: /without a location/ }).click()
  await expect(titles(page, 'Ideas').last()).toHaveText('Secret beach')

  await page.getByRole('button', { name: 'Add a stay, ticket or pin' }).click()
  await page.getByRole('button', { name: 'Pin on the map' }).click()
  await expect(page.getByText('Click the map where it is')).toBeVisible()
  await page.locator('.maplibregl-canvas').click({ position: { x: 900, y: 200 } })
  await page.getByRole('textbox', { name: 'Name' }).fill('Viewpoint')
  await page.getByRole('button', { name: 'Save stop' }).click()
  await expect(titles(page, 'Ideas').last()).toHaveText('Viewpoint')
  await expect(day(page, 'Ideas').getByRole('link', { name: 'Directions' })).toBeVisible()
})

test('stops are saved, kept when a trip is shortened, and taken back when saving fails', async ({ page }) => {
  await answerSearch(page)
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

  await page.getByRole('button', { name: 'Add a stop to Thursday 13 May' }).click()
  await search(page).fill('belem')
  await page.getByRole('button', { name: /Tower of Belém/ }).first().click()
  await search(page).fill('Dinner')
  await page.getByRole('button', { name: /without a location/ }).click()
  const saved = page.waitForResponse((r) => r.url().includes('move_item') && r.ok())
  await day(page, 'Thursday 13 May').getByRole('button', { name: /^More for/ }).click()
  await day(page, 'Thursday 13 May').getByRole('button', { name: 'Earlier' }).click()
  await saved
  await page.reload()
  await expect(titles(page, 'Thursday 13 May')).toHaveText(['Dinner', 'Tower of Belém'])

  await page.route('**/rest/v1/items*', (route) => route.request().method() === 'POST' ? route.abort() : route.continue())
  await search(page).fill('Never saved')
  await page.getByRole('button', { name: /without a location/ }).click()
  await expect(page.getByText('That change was not saved')).toBeVisible()
  await expect(page.locator('.stop-title', { hasText: 'Never saved' })).toHaveCount(0)

  await page.getByRole('button', { name: 'More about this trip' }).click()
  await page.getByRole('button', { name: 'Edit trip' }).click()
  await page.getByLabel('Last day').fill('2027-05-12')
  await expect(page.getByText('2 stops are on days you are removing')).toBeVisible()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(titles(page, 'Ideas')).toHaveText(['Dinner', 'Tower of Belém'])
})
