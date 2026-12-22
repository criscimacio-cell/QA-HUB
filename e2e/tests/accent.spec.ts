import AxeBuilder from '@axe-core/playwright'
import { expect, settle, test } from './fixtures'

async function serious(page: import('@playwright/test').Page) {
  await settle(page)
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)
}

const linkColour = (page: import('@playwright/test').Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-accent-700').trim())

test('accent colour: crimson by default, each choice applies, is kept after reload and passes axe', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/settings')
  const group = page.getByRole('group', { name: 'Accent colour' })
  await expect(group.getByRole('radio', { name: /Crimson/ })).toBeChecked()
  await expect(page.locator('html')).not.toHaveAttribute('data-accent')
  expect(await linkColour(page)).toBe('#95002a')

  const want = { plum: '#5b3a6e', indigo: '#3730a3', petrol: '#1f5c70', graphite: '#2e3440', green: '#22573d' }
  for (const [name, colour] of Object.entries(want)) {
    await group.getByText(new RegExp('^' + name, 'i')).click()
    await expect(page.locator('html')).toHaveAttribute('data-accent', name)
    await expect(page.getByRole('status').filter({ hasText: 'Accent colour saved.' })).toBeVisible()
    expect(await linkColour(page)).toBe(colour)
    for (const theme of ['light', 'dark'] as const) {
      await page.request.patch('/api/v1/settings', { data: { theme } })
      for (const path of ['/settings', '/toolbox', '/academy']) {
        await page.goto(path)
        await expect(page.locator('html')).toHaveAttribute('data-accent', name)
        expect(await serious(page), `${name} ${theme} ${path}`).toEqual([])
      }
    }
    await page.request.patch('/api/v1/settings', { data: { theme: 'light' } })
    await page.goto('/settings')
  }
  // Saved on the server: a fresh page with no cached value still gets it.
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'green')
  await page.getByRole('group', { name: 'Accent colour' }).getByText(/^Crimson/).click()
  await expect(page.locator('html')).not.toHaveAttribute('data-accent')
})

test('passed results stay green whatever the accent', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.request.patch('/api/v1/settings', { data: { accent: 'indigo' } })
  await page.goto('/')
  const dot = page.getByText('OK', { exact: true }).locator('span[aria-hidden="true"]')
  const [dotColour, accentColour] = await dot.evaluate((el) => {
    const probe = document.createElement('span')
    probe.style.backgroundColor = 'var(--color-accent-600)'
    document.body.append(probe)
    const a = getComputedStyle(probe).backgroundColor
    probe.remove()
    return [getComputedStyle(el).backgroundColor, a]
  })
  expect(accentColour).toBe('rgb(74, 66, 184)') // indigo 600
  expect(dotColour).not.toBe(accentColour)
})
