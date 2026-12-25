import { expect, test } from '@playwright/test'

for (const [width, height] of [[1280, 800], [375, 812], [320, 700]] as const) {
  test(`the menu for stays and tickets stays inside the panel at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.route(/openfreemap|openstreetmap|transitous|open-meteo/, (route) => route.abort())
    await page.goto('/example')
    const day = page.locator('.add-options select')
    const button = page.getByRole('button', { name: 'Add a stay, ticket or pin' })
    const check = async () => {
      await button.click()
      const menu = page.getByRole('group', { name: 'Add a stay, ticket or pin' })
      const box = (await menu.boundingBox())!
      const panel = await menu.evaluate((el) => {
        let parent = el.parentElement
        while (parent && getComputedStyle(parent).overflowX === 'visible') parent = parent.parentElement
        const { left, right } = (parent ?? document.documentElement).getBoundingClientRect()
        return { left, right }
      })
      expect(box.x).toBeGreaterThanOrEqual(panel.left)
      expect(box.x + box.width).toBeLessThanOrEqual(panel.right)
      if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/menu-${width}.png` })
      await page.keyboard.press('Escape')
    }
    // Next to the day while it fits, and below it when the day has a long name.
    await check()
    await day.evaluate((select: HTMLSelectElement) => { select.style.minWidth = '17rem' })
    await check()
  })
}
