import { expect, test, type Page } from '@playwright/test'

const day = (page: Page) => page.getByRole('region', { name: /Wednesday 12 May/ })

test('walking, cycling and driving follow the roads, and can be compared', async ({ page }) => {
  const minutes = { foot: 21, bike: 9, car: 4 }
  await page.route('https://routing.openstreetmap.de/**', (route) => {
    const [, profile = 'foot', points = ''] = /routed-(\w+)\/route\/v1\/driving\/([^?]+)/.exec(route.request().url()) ?? []
    const line = points.split(';').map((p) => p.split(',').map(Number))
    return route.fulfill({ json: { code: 'Ok', waypoints: [{ distance: 1 }, { distance: 1 }], routes: [{ distance: 1700, duration: minutes[profile as 'foot'] * 60, geometry: { coordinates: line } }] } })
  })
  await page.goto('/example')
  const way = day(page).getByRole('button', { name: /ways to get to Miradouro da Graça/ })
  await expect(way).toHaveText('21 min')
  await expect(day(page).getByText('1.7 km').first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Fix the map' })).toBeAttached()

  await way.click()
  const dialog = page.getByRole('dialog', { name: 'Ways to get there' })
  await expect(dialog.getByRole('heading', { name: 'São Jorge Castle to Miradouro da Graça' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: /Walk 21 min/ })).toHaveAttribute('aria-pressed', 'true')
  // Parking is added to the drive, and traffic is not known.
  await dialog.getByRole('button', { name: /Car from 7 min/ }).click()
  await expect(dialog).toHaveCount(0)
  await expect(way).toHaveText('from 7 min')
  await expect(page.getByLabel('How you get to Miradouro da Graça')).toHaveValue('car')
})

test('when routes do not load, times are estimates', async ({ page }) => {
  await page.goto('/example')
  await expect(day(page).getByRole('button', { name: /ways to get to Miradouro da Graça/ })).toHaveText(/^about /)
})
