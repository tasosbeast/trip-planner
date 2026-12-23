import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const day = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const list = (page: Page) => page.getByRole('region', { name: 'Stays and tickets' })
const pdf = (name: string, size = 0) => ({
  name, mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(size)]),
})

test('a hotel found by search appears on its days and on the map', async ({ page }) => {
  await page.route('https://photon.komoot.io/**', (route) => route.fulfill({ json: { features: [{
    properties: { osm_type: 'N', osm_id: 1, name: 'Hotel Avenida', city: 'Lisbon', country: 'Portugal', osm_key: 'tourism', osm_value: 'hotel' },
    geometry: { coordinates: [-9.142, 38.716] },
  }] } }))
  await page.goto('/example')
  await page.getByRole('button', { name: 'Add a stay' }).click()
  const form = page.getByRole('dialog', { name: 'New stay' })
  await form.getByLabel('Hotel or place').fill('avenida')
  await form.getByRole('button', { name: /Hotel Avenida/ }).click()
  await expect(form.getByText('On the map: Lisbon, Portugal')).toBeVisible()
  await form.getByRole('group', { name: 'Check in' }).getByLabel('Date').fill('2027-05-13')
  await form.getByRole('group', { name: 'Check out' }).getByLabel('Date').fill('2027-05-13')
  await form.getByRole('button', { name: 'Save stay' }).click()
  await expect(form.getByRole('alert')).toContainText('at least one day after')
  await form.getByRole('group', { name: 'Check out' }).getByLabel('Date').fill('2027-05-15')
  await form.getByRole('button', { name: 'Save stay' }).click()

  await expect(day(page, 'Thursday 13 May').getByRole('button', { name: /Check in Hotel Avenida/ })).toBeVisible()
  await expect(day(page, 'Friday 14 May').getByRole('button', { name: /Staying Hotel Avenida/ })).toBeVisible()
  await expect(day(page, 'Saturday 15 May').getByRole('button', { name: /Check out Hotel Avenida/ })).toBeVisible()
  await page.getByRole('button', { name: 'Stay: Hotel Avenida' }).dispatchEvent('click')
  await expect(page.getByRole('dialog', { name: 'Hotel Avenida' }).getByRole('link', { name: 'Directions' })).toBeVisible()
})

test('a ticket and its files are saved, opened, changed and removed', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Anna')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Lisbon')
  await page.getByLabel('First day').fill('2027-05-12')
  await page.getByLabel('Last day').fill('2027-05-14')
  await page.getByRole('button', { name: 'Create trip' }).click()

  await page.getByRole('button', { name: 'Add a ticket' }).click()
  const form = page.getByRole('dialog', { name: 'New ticket' })
  await form.getByLabel('Name or number').fill('A3 750')
  await form.getByRole('textbox', { name: 'From' }).fill('Αθήνα')
  await form.getByRole('textbox', { name: 'To' }).fill('Lisbon')
  await form.getByRole('group', { name: 'Departs' }).getByLabel('Time').fill('23:10')
  await form.getByRole('group', { name: 'Arrives' }).getByLabel('Date').fill('2027-05-13')
  await form.getByRole('group', { name: 'Arrives' }).getByLabel('Time').fill('01:40')
  await form.getByLabel('Booking reference').fill('XK42PL')
  await form.getByLabel(/Cost/).fill('140,50')
  await form.getByLabel('Add files').setInputFiles([
    pdf('Εισιτήριο Άννα.pdf'), pdf('huge.pdf', 10 * 1024 * 1024), { name: 'page.html', mimeType: 'text/html', buffer: Buffer.from('x') },
  ])
  await expect(form.getByRole('alert')).toContainText('huge.pdf is larger than 10 MB. page.html is not a PDF')

  // Failing to save must keep everything typed.
  await page.route('**/rest/v1/bookings*', (route) => route.request().method() === 'POST' ? route.abort() : route.continue())
  await form.getByRole('button', { name: 'Save ticket' }).click()
  await expect(form.getByText('This was not saved')).toBeVisible()
  await page.unroute('**/rest/v1/bookings*')
  await form.getByRole('button', { name: 'Save ticket' }).click()
  await expect(form).toBeHidden()

  await page.reload()
  await expect(day(page, 'Wednesday 12 May').getByRole('button', { name: /Departs A3 750 23:10/ })).toBeVisible()
  await day(page, 'Thursday 13 May').getByRole('button', { name: /Arrives A3 750 01:40/ }).click()
  const details = page.getByRole('dialog', { name: 'A3 750' })
  await expect(details.getByText('XK42PL')).toBeVisible()
  await expect(details.getByText('€140.50')).toBeVisible()
  const signed = page.waitForResponse((r) => r.url().includes('/object/sign/') && r.request().method() === 'POST')
  const popup = context.waitForEvent('page')
  await details.getByRole('button', { name: 'Open Εισιτήριο Άννα.pdf' }).click()
  await popup
  const { signedURL } = (await (await signed).json()) as { signedURL: string }
  const file = await page.request.get(`http://127.0.0.1:54321/storage/v1${signedURL}`)
  expect(file.headers()['content-type']).toBe('application/pdf')
  expect((await file.body()).toString()).toBe('%PDF-1.4\n')
  expect((await page.request.get(`http://127.0.0.1:54321/storage/v1${signedURL.split('?')[0]?.replace('/sign/', '/public/')}`)).ok()).toBe(false)

  // A file that fails to upload is named, and the booking keeps its other changes.
  await details.getByRole('button', { name: 'Edit' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit ticket' })
  await edit.getByLabel('Name or number').fill('A3 751')
  await edit.getByRole('button', { name: 'Remove Εισιτήριο Άννα.pdf' }).click()
  await edit.getByLabel('Add files').setInputFiles([pdf('seat.pdf')])
  await page.route('**/storage/v1/object/trip-files/*/*', (route) => route.request().method() === 'POST' ? route.abort() : route.continue())
  await edit.getByRole('button', { name: 'Save ticket' }).click()
  await expect(page.getByText('not the change to seat.pdf')).toBeVisible()
  await page.unroute('**/storage/v1/object/trip-files/*/*')
  await expect(list(page).getByRole('button', { name: /A3 751/ })).not.toContainText('file')

  // Moving the trip leaves the ticket on its own date, marked.
  await page.getByRole('button', { name: 'Edit trip' }).click()
  await page.getByLabel('First day').fill('2027-05-14')
  await expect(page.getByText('Stays and tickets keep their own dates.')).toBeVisible()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(list(page).getByText('Outside the trip dates')).toBeVisible()

  await list(page).getByRole('button', { name: /A3 751/ }).click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await page.getByRole('button', { name: 'Remove booking' }).click()
  await expect(list(page).getByText('Hotels, flights and other tickets')).toBeVisible()

  // Deleting a trip takes its files with it.
  await page.getByRole('button', { name: 'Add a ticket' }).click()
  await form.getByLabel('Name or number').fill('Ferry')
  await form.getByLabel('Add files').setInputFiles([pdf('ferry.pdf')])
  await form.getByRole('button', { name: 'Save ticket' }).click()
  await expect(list(page).getByText('1 file')).toBeVisible()
  const removed = page.waitForResponse((r) => r.url().endsWith('/object/trip-files') && r.request().method() === 'DELETE')
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: 'Delete trip' }).click()
  expect(await (await removed).json()).toHaveLength(1)
  await expect(page.getByRole('heading', { name: 'Your trips' })).toBeVisible()
})
