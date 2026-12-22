import AxeBuilder from '@axe-core/playwright'
import { expect, test, settle } from './fixtures'

async function serious(page: import('@playwright/test').Page) {
  await settle(page)
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}

for (const theme of ['light', 'dark'] as const) {
  test(`new QA tools pass axe in ${theme} theme`, async ({ page, request, consoleErrors }) => {
    void consoleErrors
    // No colour fades, so axe never measures contrast halfway through a transition.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await request.patch('/api/v1/settings', { data: { theme } })
    for (const tool of ['boundary', 'dates', 'pairwise', 'edge', 'timestamp', 'curl']) {
      await page.goto(`/toolbox?tool=${tool}`)
      await expect(page.getByRole('button', { pressed: true })).toBeVisible()
      await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/)
      if (tool === 'timestamp') await page.getByRole('button', { name: 'Now' }).click()
      if (tool === 'curl')
        await page.getByLabel('cURL command').fill("curl 'https://x.test/a' -H 'Authorization: Bearer abc'")
      expect(await serious(page), tool).toEqual([])
    }
  })

  test(`checklist page and knowledge filters pass axe in ${theme} theme`, async ({ page, request, consoleErrors }) => {
    void consoleErrors
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await request.patch('/api/v1/settings', { data: { theme } })
    await page.goto('/knowledge/reference/api-testing')
    await expect(page.getByRole('heading', { level: 1, name: 'API testing checklist' })).toBeVisible()
    await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/)
    expect(await serious(page)).toEqual([])
    await page.goto('/knowledge')
    await expect(page.getByRole('link', { name: 'Regression checklist before a release' })).toBeVisible()
    await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/)
    expect(await serious(page)).toEqual([])
  })
}

test('save a checklist copy, then find it by type and module', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/knowledge/reference/environment-smoke-test')
  await page.getByRole('button', { name: 'Save a copy to my notes' }).click()
  // Same title as the checklist, so wait for the note's own page, not just the heading.
  await expect(page).toHaveURL(/\/knowledge\/(?!reference\/)[^/]+$/)
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible()
  const module = `Claims-${Date.now()}` // unique, so repeated runs on one database do not collide
  await page.getByRole('textbox', { name: 'Module' }).fill(module)
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  await page.getByRole('link', { name: '← Knowledge' }).click()
  await page.getByLabel('Show type').selectOption('checklist')
  // The module list arrives with the item list; wait for it before choosing.
  await expect(page.getByLabel('Show module').locator('option', { hasText: module })).toHaveCount(1)
  await page.getByLabel('Show module').selectOption(module)
  // The built-in checklist has the same title; the filtered list shows only the saved copy.
  const yours = page.locator('section, div').filter({ has: page.getByRole('heading', { name: 'Your items' }) }).last()
  await expect(yours.getByRole('link', { name: 'Test environment readiness (smoke test)' })).toHaveCount(1)
  await expect(yours.getByText(`Checklist · ${module}`, { exact: false })).toBeVisible()
})
