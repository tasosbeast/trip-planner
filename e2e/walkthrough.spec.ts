import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

test.use({ storageState: { cookies: [], origins: [] } })

const around = (page: Page) => page.getByRole('dialog', { name: 'A look around' })
const card = (page: Page) => page.locator('.walkthrough-card')

async function newTrip(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Nora')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'New trip' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('First trip')
  await page.getByLabel('First day').fill('2027-05-12')
  await page.getByLabel('Last day').fill('2027-05-15')
  await page.getByRole('button', { name: 'Create trip' }).click()
}

for (const [name, size] of [['phone', { width: 375, height: 812 }], ['small', { width: 320, height: 568 }], ['computer', { width: 1440, height: 900 }]] as const) {
  test(`shows a new person around once, on a ${name}`, async ({ page }) => {
    await page.setViewportSize(size)
    await newTrip(page)
    const titles = ['Add your places', 'Every day has its own line', 'Let the app order your days', 'See it on the map']
    for (const [i, title] of titles.entries()) {
      await expect(around(page).getByRole('heading', { name: title })).toBeVisible()
      // The light has moved, and both it and the words are on the screen without covering each other.
      await page.waitForTimeout(350)
      const [light, words] = [await page.locator('.walkthrough-light').boundingBox(), await card(page).boundingBox()]
      if (!light || !words) throw new Error('Nothing is lit up')
      for (const box of [light, words]) {
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.y).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(size.width)
        expect(box.y + box.height).toBeLessThanOrEqual(size.height)
      }
      const apart = words.x >= light.x + light.width || words.y >= light.y + light.height || words.y + words.height <= light.y
      expect(apart || (name === 'computer' && i === 3)).toBe(true)
      if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/around-${name}-${i + 1}.png` })
      if (i === 0) expect((await new AxeBuilder({ page }).include('.walkthrough').analyze()).violations.map((v) => v.id)).toEqual([])
      if (i < 3) await around(page).getByRole('button', { name: 'Next' }).click()
    }
    await around(page).getByRole('button', { name: 'Done' }).click()
    await expect(around(page)).toHaveCount(0)

    await page.reload()
    await expect(page.getByRole('heading', { name: 'First trip' })).toBeVisible()
    await expect(around(page)).toHaveCount(0)
  })
}

test('can be left at once, and opened again', async ({ page }) => {
  await newTrip(page)
  await expect(around(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(around(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'More about this trip' }).click()
  await page.getByRole('button', { name: 'Show me around' }).click()
  await around(page).getByRole('button', { name: 'Next' }).click()
  await around(page).getByRole('button', { name: 'Back' }).click()
  await expect(around(page).getByRole('heading', { name: 'Add your places' })).toBeVisible()
  await around(page).getByRole('button', { name: 'Skip' }).click()
  await expect(around(page)).toHaveCount(0)
})

test('the words stay on the screen of a slow phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 623 })
  // Frames that come early find the dialog still closed, as on a real phone.
  await page.addInitScript(() => {
    const later = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (run) => {
      if (document.querySelector('dialog.walkthrough:not([open])')) {
        run(performance.now())
        return 0
      }
      return later(run)
    }
  })
  await newTrip(page)
  await expect(card(page)).toBeVisible()
  await page.waitForTimeout(350)
  const words = await card(page).boundingBox()
  expect(words!.x).toBeGreaterThanOrEqual(0)
  expect(words!.x + words!.width).toBeLessThanOrEqual(360)
  expect(words!.y + words!.height).toBeLessThanOrEqual(623)
})

for (const size of [{ width: 360, height: 623 }, { width: 1440, height: 900 }]) {
  test(`lights up only the button it is about, at ${size.width} wide`, async ({ page }) => {
    await page.setViewportSize(size)
    await newTrip(page)
    await around(page).getByRole('button', { name: 'Skip' }).click()
    await page.getByRole('searchbox', { name: 'Add a place or an idea' }).fill('Old town')
    await page.getByRole('button', { name: /without a location/ }).click()
    const button = page.getByRole('button', { name: 'Plan my days' })
    await expect(button).toBeVisible()
    // Beside it, as in a trip with places whose hours are not known.
    await page.locator('.plan-tools').evaluate((tools) => tools.insertAdjacentHTML('beforeend', '<button type="button" class="button quiet">Opening hours: 25 to check</button>'))
    await page.getByRole('button', { name: 'More about this trip' }).click()
    await page.getByRole('button', { name: 'Show me around' }).click()
    await around(page).getByRole('button', { name: 'Next' }).click()
    await around(page).getByRole('button', { name: 'Next' }).click()
    await page.waitForTimeout(350)
    const [light, target, words] = [await page.locator('.walkthrough-light').boundingBox(), await button.boundingBox(), await card(page).boundingBox()]
    expect(Math.abs(light!.width - target!.width - 16)).toBeLessThan(2)
    expect(words!.x >= light!.x + light!.width || words!.y >= light!.y + light!.height).toBe(true)
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/around-button-${size.width}.png` })
  })
}
