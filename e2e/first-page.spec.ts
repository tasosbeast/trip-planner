import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

for (const [width, height] of [[320, 640], [375, 812], [1363, 800]] as const) {
  test(`the first page says that it is free and what it does, at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(page.getByText('Free to use. No card needed.')).toBeVisible()
    await expect(page.locator('.auth-uses li')).toHaveCount(3)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.waitForTimeout(2500)
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/within-home-${width}.png` })
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  })
}

test('no line of the picture runs through the words of the first page', async ({ page }) => {
  for (const [width, height] of [[1280, 720], [1363, 800], [1366, 768], [1440, 900], [1536, 730], [1920, 1080]] as const) {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    const crossed = await page.evaluate(() => {
      const range = document.createRange()
      const words = [...document.querySelectorAll('.auth-intro > :is(h1, p, a), .auth-uses li')].flatMap((e) => { range.selectNodeContents(e); return [...range.getClientRects()] })
      return [...document.querySelectorAll<SVGLineElement>('.night-map line.night-ride, .night-map line.night-walk')].flatMap((line) => {
        const at = line.getScreenCTM()!
        return Array.from({ length: 101 }, (_, i) => new DOMPoint(
          line.x1.baseVal.value + (line.x2.baseVal.value - line.x1.baseVal.value) * i / 100, line.y1.baseVal.value + (line.y2.baseVal.value - line.y1.baseVal.value) * i / 100,
        ).matrixTransform(at)).filter((p) => words.some((r) => p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom)).map((p) => [Math.round(p.x), Math.round(p.y)])
      }).slice(0, 3)
    })
    expect(crossed, `${width} by ${height}`).toEqual([])
  }
})
