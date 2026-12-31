import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const stop = (page: Page, name: string) => page.locator('.plan-panel li', { has: page.locator('.stop-title', { hasText: name }) })
const openHours = async (page: Page, name: string) => {
  await page.locator('.stop', { hasText: name }).click()
  await stop(page, name).getByRole('button', { name: /^More for/ }).click()
  await stop(page, name).getByRole('button', { name: 'Opening hours', exact: true }).click()
}

test('pasted hours warn about a visit and offer a time that works', async ({ page }) => {
  await page.goto('/example')
  await expect(page.locator('.stop-warning')).toHaveCount(0)
  await openHours(page, 'MAAT museum')
  await page.getByLabel(/^Paste the hours/).fill('A nice museum')
  await expect(page.getByText('No opening hours found')).toBeVisible()
  await page.getByLabel(/^Paste the hours/).fill('Thursday 10 AM–5 PM')
  await expect(page.getByLabel('Thursday closes')).toHaveValue('17:00')
  await page.getByLabel('Thursday closes').fill('16:30')
  await page.getByRole('button', { name: 'Confirm hours' }).click()

  const maat = stop(page, 'MAAT museum')
  await expect(maat.locator('.stop-warning')).toHaveText('Closes 16:30, 30 min after you arrive')
  await expect(maat).toContainText('Open 10:00 to 16:30. Hours confirmed')
  await maat.getByRole('button', { name: 'Go at 15:00' }).click()
  await expect(page.locator('.stop-warning')).toHaveCount(0)

  await openHours(page, 'Pena Palace')
  await page.getByLabel('Friday: open or closed').selectOption('Closed')
  await page.getByLabel('Saturday: open or closed').selectOption('Open all day')
  await page.getByRole('button', { name: 'Confirm hours' }).click()
  await expect(stop(page, 'Pena Palace').locator('.stop-warning')).toHaveText('Closed on Fridays')
  await stop(page, 'Pena Palace').getByRole('button', { name: 'Move to Saturday 15 May' }).click()
  // It is now last that day, after a stop you cannot leave by 10:30.
  await expect(stop(page, 'Pena Palace').locator('.stop-warning')).toHaveText(/^You can be here at 1\d:\d\d: .*on the way$/)
})

test('the list of hours to check gets shorter as they are confirmed', async ({ page }) => {
  await page.goto('/example')
  const button = page.getByRole('button', { name: /^Check opening hours/ })
  const before = Number((await button.textContent())?.match(/\d+/)?.[0])
  await button.click()
  await expect(page.getByRole('dialog').getByRole('button', { name: /São Jorge Castle.*Add hours$/ })).toBeVisible()
  await page.getByRole('button', { name: /Gulbenkian Museum.*not confirmed.*Confirm$/ }).click()
  await page.getByRole('button', { name: 'Confirm hours' }).click()
  await expect(page.getByRole('dialog').getByRole('button', { name: /São Jorge Castle/ })).toBeVisible()
  await expect(page.getByRole('dialog').getByText('Gulbenkian Museum')).toHaveCount(0)
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(button).toHaveText(`Check opening hours (${before - 1})`)
})

test('a new stop brings its hours from OpenStreetMap, and confirming them is saved', async ({ page }) => {
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [{
    type: 'Feature', geometry: { type: 'Point', coordinates: [-9.2159, 38.6916] },
    properties: { osm_type: 'W', osm_id: 1, name: 'Tower of Belém', city: 'Lisbon', country: 'Portugal', osm_key: 'tourism', osm_value: 'attraction' },
  }] } }))
  let asked = ''
  await page.route('https://nominatim.openstreetmap.org/**', (route) => {
    asked = route.request().url()
    return route.fulfill({ json: [{ lat: '38.6916', lon: '-9.2159', extratags: { opening_hours: 'Tu-Su 10:00-17:30', website: 'https://torrebelem.gov.pt' } }] })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Lisbon')
  await page.getByLabel('First day').fill('2027-05-10')
  await page.getByLabel('Last day').fill('2027-05-11')
  await page.getByRole('button', { name: 'Create trip' }).click()

  await page.getByRole('button', { name: 'Add a stop to Monday 10 May' }).click()
  await page.getByRole('searchbox', { name: 'Add a place or an idea' }).fill('belem')
  await page.getByRole('button', { name: /Tower of Belém/ }).first().click()
  const tower = stop(page, 'Tower of Belém')
  await expect(tower.locator('.stop-warning')).toHaveText('Closed on Mondays (hours not confirmed)')
  expect(asked).toContain('osm_ids=W1')
  await tower.getByRole('button', { name: /^More for/ }).click()
  await expect(tower.getByRole('link', { name: 'Website' })).toBeVisible()

  await tower.getByRole('button', { name: 'Opening hours', exact: true }).click()
  const saved = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.ok())
  await page.getByRole('button', { name: 'Confirm hours' }).click()
  await saved
  await page.reload()
  await expect(tower.locator('.stop-warning')).toHaveText('Closed on Mondays')
})

// The built app too: the reader's files are loaded differently there.
for (const origin of ['', 'http://localhost:4173']) {
  test(`a screenshot is read on the device${origin && ', in the built app'}`, async ({ page, context }) => {
    test.setTimeout(60_000)
    const drawing = await context.newPage()
    await drawing.setViewportSize({ width: 420, height: 260 })
    await drawing.setContent(`<body style="margin:16px;font:16px Arial"><table cellpadding="5">
      <tr><td>Thursday</td><td>10 AM-4 PM</td></tr><tr><td>Friday</td><td>Closed</td></tr>
      <tr><td>Σάββατο</td><td>10:00 π.μ.–5:30 μ.μ.</td></tr></table>`)
    const buffer = await drawing.screenshot()
    await drawing.close()

    await page.goto(`${origin}/example`)
    await openHours(page, 'MAAT museum')
    const sent: string[] = []
    page.on('request', (r) => { if (r.method() !== 'GET' && !r.url().startsWith('blob:')) sent.push(r.url()) })
    await page.getByLabel('Read a photo or screenshot').setInputFiles({ name: 'hours.png', mimeType: 'image/png', buffer })
    await expect(page.getByText('Compare each day with the photo')).toBeVisible({ timeout: 40_000 })
    await expect(page.getByLabel('Thursday opens')).toHaveValue('10:00')
    await expect(page.getByLabel('Thursday closes')).toHaveValue('16:00')
    await expect(page.getByLabel('Friday: open or closed')).toHaveValue('closed')
    await expect(page.getByLabel('Saturday opens')).toHaveValue('10:00')
    await expect(page.getByLabel('Saturday closes')).toHaveValue('17:30')
    await expect(page.getByAltText('Your photo of the opening hours')).toBeVisible()
    expect(sent).toEqual([])
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/photo${origin ? 'b' : ''}.png` })

    await page.getByLabel('Choose another photo').setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('no picture') })
    await expect(page.getByText('could not be opened')).toBeVisible()
  })
}
