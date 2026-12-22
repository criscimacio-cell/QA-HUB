import AxeBuilder from '@axe-core/playwright'
import { expect, test, settle } from './fixtures'

const PAGES = ['/', '/tickets', '/testcases', '/knowledge', '/toolbox', '/academy', '/practice', '/mentor', '/progress', '/settings']

for (const [name, size] of [
  ['phone', { width: 390, height: 800 }],
  ['tablet', { width: 1024, height: 700 }],
  ['laptop', { width: 1366, height: 680 }],
  ['wide monitor', { width: 1920, height: 960 }],
] as const) {
  test(`${name} (${size.width}px): no page scrolls sideways`, async ({ page }) => {
    await page.setViewportSize(size)
    for (const path of PAGES) {
      await page.goto(path)
      await expect(page.locator('main h1')).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, `${path} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(0)
    }
  })
}

test('wide monitor: work pages use the width', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 960 })
  await page.goto('/tickets')
  const w = await page.locator('main > div').evaluate((el) => el.getBoundingClientRect().width)
  expect(w).toBeGreaterThan(1500)
})

test('phone: the menu opens over the page, closes after choosing a page, and passes axe', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav).toBeHidden()
  await page.getByRole('button', { name: 'Show menu' }).click()
  await expect(nav).toBeVisible()
  await settle(page)
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  await nav.getByRole('link', { name: 'Toolbox' }).click()
  await expect(page).toHaveURL(/\/toolbox/)
  await expect(nav).toBeHidden()
  await page.getByRole('button', { name: 'Show menu' }).click()
  await page.keyboard.press('Escape')
  await expect(nav).toBeHidden()
})
