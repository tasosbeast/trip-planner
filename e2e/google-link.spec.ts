import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const box = (page: Page) => page.getByRole('searchbox', { name: 'Add a place or an idea' })
const ideas = (page: Page) => page.getByRole('region', { name: 'Ideas', exact: true })
const SHORT = 'https://maps.app.goo.gl/uMZJZxdWNGg1Ci7f7?g_st=ic'

/** What Google and the place search would answer. */
async function answers(page: Page, target: string | null, features: object[] = []) {
  await page.route('**/api/map-link?**', (route) => (target ? route.fulfill({ json: { url: target } }) : route.fulfill({ status: 502, json: { url: null } })))
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: new URL(route.request().url()).searchParams.has('layer') ? [] : features } }))
}

test('a link shared from a phone adds the place, on the map', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await answers(page, 'https://maps.google.com?q=Caf%C3%A9+A+Brasileira,+R.+Garrett+122,+1200-273+Lisboa,+Portugal&ftid=0xd19347f0d8a7b8d:0x3a1b2c&entry=gps', [])
  await page.goto('/example')
  // The number of the area is made up here, so the answer is placed at it.
  await page.route('https://photon.komoot.io/**', (route) => {
    const at = new URL(route.request().url()).searchParams
    return route.fulfill({ json: { features: [{
      properties: { osm_type: 'N', osm_id: 7, name: 'A Brasileira', street: 'Rua Garrett', city: 'Lisbon', country: 'Portugal', osm_key: 'amenity', osm_value: 'cafe' },
      geometry: { coordinates: [Number(at.get('lon')), Number(at.get('lat'))] },
    }] } })
  })
  await box(page).fill(`Café A Brasileira ${SHORT}`)
  const found = page.getByRole('button', { name: /^Café A Brasileira.*Rua Garrett, Lisbon/ })
  await expect(found).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/google-phone.png` })
  const { violations } = await new AxeBuilder({ page }).include('.add-place').analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await found.click()
  await expect(box(page)).toHaveValue('')
  await expect(ideas(page).getByText('Café A Brasileira')).toBeVisible()
  await expect(ideas(page).getByRole('link', { name: 'Directions' })).toBeVisible()
})

test('a long link of the website keeps its exact position', async ({ page }) => {
  await answers(page, null)
  await page.goto('/example')
  await box(page).fill(`https://www.google.com/maps/place/Jardim+do+Torel/@38.7164,-9.1316,17z/data=!3m1!4b1!4m6!3m5!1s0xd19338a1b2c3d4e:0xdeadbeef!8m2!3d38.71642!4d-9.13161!16s%2Fg%2F1?entry=tts&g_ep=${'A'.repeat(300)}`)
  await page.getByRole('button', { name: /^Jardim do Torel/ }).click()
  await expect(ideas(page).getByRole('link', { name: 'Directions' })).toHaveAttribute('href', /38\.71642/)
})

test('a place that is not found keeps its name and address, and other links explain themselves', async ({ page }) => {
  await answers(page, 'https://maps.google.com?q=Tiny+Bar,+Beco+Novo+3,+Lisboa&ftid=0xd19347f0d8a7b8d:0x3a1b2c')
  await page.goto('/example')
  await box(page).fill('https://www.google.com/maps/dir/Lisbon/Sintra/@38.7,-9.2,12z')
  await expect(page.getByText('That link is for directions.')).toBeVisible()
  await expect(page.getByRole('button', { name: /without a location/ })).toHaveCount(0)
  await box(page).fill(SHORT)
  await expect(page.getByText('Not found on this map.')).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/google-none.png` })
  await page.getByRole('button', { name: 'Add “Tiny Bar” without a location' }).click()
  await expect(ideas(page).getByText('Beco Novo 3, Lisboa')).toBeVisible()
})

test('says so when the link cannot be opened', async ({ page }) => {
  await answers(page, null)
  await page.goto('/example')
  await box(page).fill(SHORT)
  await expect(page.getByText('That link could not be opened.')).toBeVisible()
})

test('the second search takes over when the first is not answering', async ({ page }) => {
  let first = 0
  await page.route('https://photon.komoot.io/**', (route) => { first++; return route.abort() })
  await page.route('https://api.transitous.org/api/v1/geocode?**', (route) => route.fulfill({
    headers: { 'access-control-allow-origin': '*' },
    json: [{ type: 'PLACE', category: 'museum_16', name: 'Museu do Fado', id: 'way/1', lat: 38.711, lon: -9.128, areas: [{ name: 'Portugal', adminLevel: 2 }, { name: 'Lisbon', adminLevel: 7, default: true }] }],
  }))
  await page.goto('/example')
  await box(page).fill('Museu')
  await expect(page.getByRole('button', { name: 'Museu do Fado Lisbon, Portugal' })).toBeVisible()
  await box(page).fill('Museu do Fado')
  await expect(page.getByText('Searching')).toHaveCount(0)
  await page.getByRole('button', { name: 'Museu do Fado Lisbon, Portugal' }).click()
  await expect(ideas(page).getByRole('link', { name: 'Directions' })).toHaveAttribute('href', /38\.711/)
  expect(first).toBe(1)
})

test('a stay takes a Google Maps link too', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await answers(page, 'https://www.google.com/maps/place/Kendwa+Breeze+Bungalows/@-5.75,39.29,17z/data=!3m1!4b1!4m6!3m5!1s0x185cd19338a1b2c3:0xdeadbeef!8m2!3d-5.7512!4d39.2934')
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Vera')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Your trips' })).toBeVisible()
  const id = await page.evaluate(async () => {
    const { supabase } = await import(/* @vite-ignore */ '/src/lib/supabase.ts' as string) as { supabase: { rpc: (name: string, args: object) => Promise<{ data: { id: string } }>; from: (t: string) => { insert: (row: object) => Promise<{ error: unknown }> } } }
    const { data } = await supabase.rpc('create_trip', { name: 'Zanzibar', start_date: '2027-01-17', end_date: '2027-01-19', currency: 'EUR' })
    const { error } = await supabase.from('bookings').insert({ trip_id: data.id, kind: 'stay', title: 'https://maps.app.goo.gl/uMZJZxdWNGg1Ci7f7', start_date: '2027-01-17', end_date: '2027-01-18' })
    if (error) throw new Error(JSON.stringify(error))
    return data.id
  })
  await page.goto(`/trips/${id}`)
  await page.getByRole('button', { name: /maps\.app\.goo\.gl/ }).first().click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const field = dialog.getByRole('textbox', { name: 'Hotel or place' })
  // Saved as a name before this worked. It opens by itself.
  const place = dialog.getByRole('button', { name: /^Kendwa Breeze Bungalows/ })
  await expect(place).toBeVisible()
  await dialog.getByRole('button', { name: 'Save stay' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Choose the place under the link')
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/stay-link.png` })
  expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations.map((v) => v.id)).toEqual([])
  await field.fill('Kendwa Breeze')
  await expect(dialog.getByText('Not found with that name.')).toBeVisible()
  await field.fill(SHORT)
  await place.click()
  await expect(field).toHaveValue('Kendwa Breeze Bungalows')
  await expect(dialog.getByText(/^On the map/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Save stay' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Kendwa Breeze Bungalows').first()).toBeVisible()
})
