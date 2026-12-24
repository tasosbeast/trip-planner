import { expect, test, type Page } from '@playwright/test'

const ADDRESS = 'Rua Garrett 120, off Rua do Carmo, Lisbon, Portugal'
const feature = (osm_id: number, name: string, street: string, lng: number, lat: number) => ({
  properties: { osm_type: 'W', osm_id, name, street, city: 'Lisbon', country: 'Portugal' }, geometry: { coordinates: [lng, lat] },
})
const form = (page: Page) => page.getByRole('dialog', { name: 'Edit stop' })

async function open(page: Page, title: string) {
  await page.getByRole('searchbox', { name: 'Add a place or an idea' }).fill(title)
  await page.getByRole('button', { name: /without a location/ }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
}

test('an address puts a stop on the map', async ({ page }) => {
  const asked: string[] = []
  await page.route('https://photon.komoot.io/**', (route) => {
    const text = new URL(route.request().url()).searchParams.get('q') ?? ''
    asked.push(text)
    const found = /garrett/i.test(text) ? [feature(1, 'A Brasileira', 'Rua Garrett', -9.1421, 38.7107), feature(2, 'Rua Garrett', '', -9.1407, 38.7108)]
      : text ? [feature(3, 'Somewhere', 'Else', -9.2, 38.7)] : []
    return route.fulfill({ json: { features: found } })
  })
  await page.goto('/example')
  const ideas = page.getByRole('region', { name: 'Ideas', exact: true })

  // An idea is not an address, so nothing is suggested or chosen for it.
  await open(page, 'Coffee with a view')
  await expect(form(page).getByText('Not on the map yet.')).toBeVisible()
  await form(page).getByLabel('Address').fill(ADDRESS)
  await expect(form(page).getByText('On the map at Rua Garrett, Lisbon, Portugal.')).toBeVisible()
  expect(asked.at(-1)).toBe('Rua Garrett 120, Lisbon, Portugal')
  await expect(form(page).getByRole('button', { name: /A Brasileira/ })).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/address.png` })
  await form(page).getByRole('button', { name: 'Save stop' }).click()
  await expect(ideas.getByText(ADDRESS)).toBeVisible()
  await expect(ideas.getByRole('link', { name: 'Directions' })).toHaveAttribute('href', /38\.7108/)

  // It is on the map now, so another address offers a place and does not move it by itself.
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await form(page).getByLabel('Address').fill('Rua Garrett 122, Lisbon')
  await expect(form(page).getByText('stays where it is, unless you choose')).toBeVisible()
  await form(page).getByRole('button', { name: /A Brasileira/ }).click()
  await expect(form(page).getByLabel('Address')).toHaveValue('A Brasileira, Rua Garrett, Lisbon, Portugal')
  await form(page).getByRole('button', { name: 'Save stop' }).click()
  await expect(ideas.getByRole('link', { name: 'Directions' })).toHaveAttribute('href', /38\.7107/)
})

test('a stop named after its address offers the place, and saving at once still finds it', async ({ page }) => {
  await page.route('https://photon.komoot.io/**', async (route) => {
    await new Promise((done) => setTimeout(done, 700))
    await route.fulfill({ json: { features: [feature(2, 'Rua Garrett', '', -9.1407, 38.7108)] } })
  })
  await page.goto('/example')
  const ideas = page.getByRole('region', { name: 'Ideas', exact: true })
  await open(page, ADDRESS)
  await form(page).getByRole('button', { name: /Rua Garrett/ }).click()
  await expect(form(page).getByText('On the map at Rua Garrett')).toBeVisible()
  await form(page).getByRole('button', { name: 'Cancel' }).click()
  await expect(ideas.getByRole('link', { name: 'Directions' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await form(page).getByLabel('Address').fill('Rua Garrett 12, Lisbon')
  await form(page).getByRole('button', { name: 'Save stop' }).click()
  await expect(ideas.getByRole('link', { name: 'Directions' })).toBeVisible()
})
