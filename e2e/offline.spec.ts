import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

test.use({ baseURL: 'http://localhost:4173' })

const tower = { type: 'Feature', geometry: { type: 'Point', coordinates: [-9.216, 38.6916] }, properties: { osm_type: 'W', osm_id: 1, osm_key: 'tourism', osm_value: 'attraction', name: 'Belém Tower', city: 'Lisbon', country: 'Portugal' } }

async function start(page: Page, email = `${randomUUID()}@example.test`, password = randomUUID()) {
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [tower] } }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Lisbon')
  await page.getByLabel('First day').fill('2027-05-12')
  await page.getByLabel('Last day').fill('2027-05-14')
  await page.getByRole('button', { name: 'Create trip' }).click()
  await page.getByRole('searchbox', { name: 'Add a place or an idea' }).fill('belem')
  await page.getByRole('button', { name: /Belém Tower/ }).first().click()
  await expect(stop(page)).toBeVisible()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
}
const stop = (page: Page) => page.locator('.plan-panel').getByText('Belém Tower').first()
const kept = (page: Page) => page.evaluate(() => new Promise<string>((done) => {
  const open = indexedDB.open('keyval-store')
  open.onsuccess = () => {
    if (!open.result.objectStoreNames.contains('keyval')) return done('')
    const all = open.result.transaction('keyval').objectStore('keyval').getAll()
    all.onsuccess = () => { open.result.close(); done(JSON.stringify(all.result)) }
  }
}))

test('a trip you opened can be read, but not changed, without a connection', async ({ page, context }) => {
  await start(page)
  await expect.poll(() => kept(page)).toContain('Belém Tower')
  await context.setOffline(true)
  const bar = page.getByText('Offline. You can read, but not edit.')
  await expect(bar).toBeVisible()

  // An hour later the sign-in has run out, and cannot be renewed here.
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.endsWith('-auth-token')) ?? ''
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key) ?? '{}'), expires_at: 1000 }))
  })
  await page.reload()
  await expect(stop(page)).toBeVisible()
  await expect(bar).toBeVisible()
  await expect(page.getByRole('searchbox', { name: 'Add a place or an idea' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Edit trip|People|Delete|Add a stay|Plan my days|Add a stop/ })).toHaveCount(0)
  // Only what can be read is left in the menu.
  const more = page.getByRole('button', { name: 'More about this trip' })
  await expect(more).toBeHidden()
  const size = page.viewportSize()!
  await page.setViewportSize({ width: 375, height: 812 })
  await more.click()
  await expect(page.locator('.stop-menu-list > *')).toHaveText(['Packing list'])
  await page.getByRole('link', { name: 'Packing list' }).click()
  await expect(page.getByText('Nothing on the list yet.')).toBeVisible()
  await expect(page.getByLabel('What to bring')).toHaveCount(0)
  await page.setViewportSize(size)
  await page.goBack()
  await stop(page).click()
  await expect(page.getByRole('button', { name: /^(Edit|More for .*|Remove)$/ })).toHaveCount(0)
  await expect(page.getByLabel(/^(Arrive|Stay) at/)).toHaveCount(0)

  // The budget was never opened here.
  await page.getByRole('link', { name: 'Budget' }).click()
  await expect(page.getByText('This is not saved on this device yet.')).toBeVisible()
  await page.getByRole('link', { name: 'Go to your trips' }).click()
  await expect(page.getByRole('link', { name: /Lisbon/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'New trip' })).toHaveCount(0)

  await context.setOffline(false)
  await expect(bar).toHaveCount(0)
  await page.getByRole('link', { name: /Lisbon/ }).click()
  await page.getByRole('link', { name: 'Budget' }).click()
  await expect(page.getByText('Nothing spent yet.')).toBeVisible({ timeout: 15_000 })
})

test('typing is not lost when the connection drops, and signing out leaves nothing behind', async ({ page, context }) => {
  await start(page)
  // A stop you just added is already open.
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByLabel('Notes').fill('Bring water')
  await context.setOffline(true)
  await expect(page.getByText('You are offline. Keep this open')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save stop' })).toBeDisabled()
  await context.setOffline(false)
  await expect(page.getByLabel('Notes')).toHaveValue('Bring water')
  await page.getByRole('button', { name: 'Save stop' }).click()
  await expect(page.getByText('Bring water')).toBeVisible()

  await expect.poll(() => kept(page)).toContain('Bring water')
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('map-tiles')).keys()).length)).toBeGreaterThan(0)
  await page.getByRole('link', { name: 'Your trips' }).click()
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByLabel('Password')).toBeVisible()
  // Longer than the pause between two saves to the device.
  await page.waitForTimeout(1500)
  expect(await kept(page)).not.toMatch(/Lisbon|Belém|Bring water/)
  const mapAreas = () => page.evaluate(async () => {
    const found = await Promise.all((await caches.keys()).filter((name) => name.startsWith('map-')).map(async (name) => (await caches.open(name)).keys()))
    return found.flat().map((r) => r.url)
  })
  expect(await mapAreas()).toEqual([])
  await page.reload()
  await expect(page.getByLabel('Password')).toBeVisible()
})

test('the next trip can be read without a connection, even if it was never opened here', async ({ page, browser }) => {
  const [email, password] = [`${randomUUID()}@example.test`, randomUUID()]
  await start(page, email, password)

  const other = await browser.newContext({ baseURL: 'http://localhost:4173' })
  const phone = await other.newPage()
  await phone.goto('/')
  await phone.getByLabel('Email').fill(email)
  await phone.getByLabel('Password').fill(password)
  await phone.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(phone.getByRole('heading', { name: /days to Lisbon/ })).toBeVisible()
  await phone.evaluate(async () => { await navigator.serviceWorker.ready })
  await expect.poll(() => kept(phone)).toContain('Belém Tower')
  await other.setOffline(true)
  await phone.reload()
  await phone.getByRole('link', { name: /Open the trip/ }).click()
  await expect(stop(phone)).toBeVisible()
  await other.close()
})

test('it can be installed', async ({ page, request }) => {
  await page.goto('/')
  const link = await page.locator('link[rel=manifest]').getAttribute('href')
  const manifest = await (await request.get(link ?? '')).json() as { name: string; display: string; icons: { src: string }[] }
  expect(manifest).toMatchObject({ name: 'Trip planner', display: 'standalone' })
  for (const { src } of manifest.icons) expect((await request.get(src)).headers()['content-type']).toBe('image/png')
})

test('the example says that it can still be changed without a connection', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.route(/openfreemap|photon|overpass/, (route) => route.abort())
  await page.goto('/example')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await context.setOffline(true)
  const bar = page.locator('.offline-bar')
  await expect(bar).toHaveText('Offline. Your changes here still work.')
  const thursday = page.getByRole('region', { name: 'Thursday 13 May', exact: true })
  await thursday.getByRole('button', { name: /^Add a stop to/ }).click()
  await page.keyboard.type('Quiet notebook break')
  // The search cannot start, so it does not say that it is searching.
  await expect(page.getByText('Place search needs a connection.')).toBeVisible()
  await expect(page.getByText('Searching for places…')).toHaveCount(0)
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/offline-example.png` })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  // One line, as the rest of the page leaves room for.
  expect((await bar.boundingBox())!.height).toBeLessThanOrEqual(37)
  await page.getByRole('button', { name: /without a location/ }).click()
  const added = thursday.locator('.stop-title', { hasText: 'Quiet notebook break' })
  await expect(added).toHaveCount(1)
  await page.reload()
  await expect(added).toHaveCount(1)
  await expect(bar).toHaveText('Offline. Your changes here still work.')
  // Elsewhere nothing can be changed.
  await page.getByRole('link', { name: 'Leave the example' }).click()
  await expect(bar).toHaveText('Offline. You can read, but not edit.')
})
