import AxeBuilder from '@axe-core/playwright'
import { expect, SECTIONS, test, settle } from './fixtures'

for (const theme of ['light', 'dark'] as const) {
  for (const s of SECTIONS) {
    test(`axe: ${s.label} in ${theme} theme has no serious or critical issues (AC12)`, async ({ page, request, consoleErrors }) => {
      void consoleErrors
      await request.patch('/api/v1/settings', { data: { theme } })
      await page.goto(s.path)
      await expect(page.getByRole('heading', { level: 1, name: s.label })).toBeVisible()
      if (s.path === '/') await expect(page.getByText('Not reachable', { exact: true })).toBeVisible()
      if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/dark/)
      await settle(page)
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
      const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
    })
  }
}

test('keyboard only: skip link, sidebar and settings (AC12)', async ({ page, request, consoleErrors }) => {
  void consoleErrors
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()

  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to content' })
  await expect(skip).toBeFocused()
  await expect(skip).toBeVisible()

  // Tab to the Settings link in the sidebar.
  const settingsLink = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Settings' })
  for (let i = 0; i < 20 && !(await settingsLink.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(settingsLink).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
  await expect(page.getByRole('main')).toBeFocused()

  // Tab into the theme radio group and pick Dark with the arrow key.
  const light = page.getByRole('radio', { name: 'Light' })
  for (let i = 0; i < 10 && !(await light.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(light).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByText('Theme saved.')).toBeVisible()
  expect((await (await request.get('/api/v1/settings')).json()).theme).toBe('dark')

  // Focus ring is visible on the focused control.
  const outline = await page.getByRole('radio', { name: 'Dark' }).evaluate((el) => getComputedStyle(el).outlineStyle)
  expect(outline).not.toBe('none')
})

test('menu can be hidden and shown with the keyboard', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/')
  const toggle = page.getByRole('button', { name: 'Hide menu' })
  await toggle.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden()
  await page.getByRole('button', { name: 'Show menu' }).press('Enter')
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
})

test('layout works at 768 px wide', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.setViewportSize({ width: 768, height: 900 })
  await page.goto('/settings')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})
