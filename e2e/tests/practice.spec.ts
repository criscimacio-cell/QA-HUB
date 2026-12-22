import AxeBuilder from '@axe-core/playwright'
import { expect, test, settle } from './fixtures'

async function axe(page: import('@playwright/test').Page) {
  await settle(page)
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}

test('claims lab: find the price defect, reset, reveal, score, write a ticket (AC08, AC21)', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/practice/automation')
  // No rootless Docker in the test environment: the runner must refuse, not run.
  await expect(page.getByRole('button', { name: 'Run code' })).toBeDisabled()
  expect(await axe(page)).toEqual([])
  await page.goto('/practice')
  expect(await axe(page)).toEqual([])
  await page.getByRole('link', { name: /Open the Medicine claim/ }).click()
  await page.getByRole('button', { name: 'Start guided' }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Medicine claim/ })).toBeVisible()
  const lines = page.getByRole('table', { name: 'Claim lines' })
  await expect(lines.getByRole('row').nth(1)).toContainText('2.50')

  await page.getByLabel('Service date (YYYY-MM-DD)').fill('2026-02-10')
  await page.getByRole('button', { name: 'Change service date' }).click()
  await expect(page.getByText('Service date changed.')).toBeVisible()
  await expect(lines.getByRole('row').nth(1)).toContainText('2.50') // planted defect: not refreshed
  expect(await axe(page)).toEqual([])

  await page.getByLabel('Quantity for line 1').fill('30')
  await page.getByRole('button', { name: 'Update line 1' }).click()
  await expect(page.getByText('Quantity must be between 1 and 30.')).toBeVisible()

  await page.getByRole('button', { name: 'Reset the system' }).click()
  await expect(page.getByLabel('Service date (YYYY-MM-DD)')).toHaveValue('2026-01-10')

  await page.getByLabel('What did you find?').fill('Price stays 2.50 after service date moves to February')
  await page.getByRole('button', { name: 'Add finding' }).click()
  await page.getByRole('button', { name: 'Show the planted defects' }).click()
  await page.getByLabel(/C1: Medicine price not refreshed/).check()
  await page.getByRole('button', { name: 'Record my result' }).click()
  await expect(page.getByText('You found 33%')).toBeVisible()
  expect(await axe(page)).toEqual([])

  await page.getByRole('link', { name: 'Write a ticket' }).click()
  await expect(page.getByLabel('Rough notes')).toHaveValue(/Price stays 2.50/)
})

test('API lab: IDOR request returns 200 in the simulator (AC08)', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/practice/eligibility-api')
  await page.getByRole('button', { name: 'Start independent' }).click()
  await page.getByLabel('Path').fill('/members/M-0003/eligibility')
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByText('Response: 200')).toBeVisible()
  await page.getByLabel('Path').fill('/members/M-9999/eligibility')
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByText('Response: 500')).toBeVisible()
  expect(await axe(page)).toEqual([])
})

test('login lab works with the keyboard only', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/practice/login')
  await page.getByRole('button', { name: 'Start guided' }).click()
  await page.getByLabel('Username').fill('nobody')
  await page.getByLabel(/^Password/).fill('x')
  await page.getByLabel(/^Password/).press('Enter')
  await expect(page.getByText(/No account with this username/).first()).toBeVisible()
  expect(await axe(page)).toEqual([])
})
