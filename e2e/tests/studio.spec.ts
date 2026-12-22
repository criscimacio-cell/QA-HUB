import AxeBuilder from '@axe-core/playwright'
import { expect, test, settle } from './fixtures'

/** Removes expected console messages; anything else still fails the test. */
function allowOnly(errors: string[], pattern: RegExp) {
  const keep = errors.filter((e) => !pattern.test(e))
  errors.splice(0, errors.length, ...keep)
}

async function axe(page: import('@playwright/test').Page) {
  await settle(page)
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}

test('defect ticket: template draft, AI fallback, save, render, copy formats (AC03-AC05)', async ({ page, consoleErrors }) => {
  await page.goto('/tickets')
  await page.getByLabel('Rough notes').fill('Medicine price does not change when service date changes.')
  await page.getByLabel(/^Title/).fill('[Claims] Medicine price not refreshed after service date change')
  await page.getByLabel(/^Module/).fill('Claims')

  // No Ollama in this setup: the AI button must fall back to the template draft, not fail.
  await page.getByRole('button', { name: 'Draft with AI' }).click()
  await expect(page.getByText('AI draft not available')).toBeVisible()
  // The browser logs the expected 503 from the AI endpoint; that one is not a page error.
  allowOnly(consoleErrors, /status of 503/)
  await expect(page.getByText('Template draft', { exact: true })).toBeVisible()
  await expect(page.getByLabel(/^Steps to Reproduce/)).toHaveValue('Not provided')
  expect(await axe(page)).toEqual([])

  await page.getByRole('button', { name: 'Save ticket' }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Medicine price not refreshed/ })).toBeVisible()
  const text = page.getByLabel('Ticket text')
  await expect(text).toContainText('Steps to Reproduce: Not provided')
  // The rough notes become the issue text word for word when the field was empty.
  await expect(text).toContainText('Issue: Medicine price does not change when service date changes.')
  await page.getByLabel('Format').selectOption('wiki')
  await expect(text).toContainText('h3.')
  await page.getByLabel('Format').selectOption('markdown')
  await expect(text).toContainText('**Title:**')
  expect(await axe(page)).toEqual([])

  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Download PDF' }).click()
  expect((await download).suggestedFilename()).toMatch(/^ticket-.*\.pdf$/)
})

test('sensitive data needs an explicit confirmation before saving (AC17)', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/tickets')
  await page.getByLabel(/^Title/).fill('Login fails for jane.doe@example.com')
  await page.getByRole('button', { name: 'Save ticket' }).click()
  await expect(page.getByText('This looks like patient data or a secret')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save anyway' })).toBeDisabled()
  expect(await axe(page)).toEqual([])
  await page.getByLabel(/I checked/).check()
  await page.getByRole('button', { name: 'Save anyway' }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Login fails/ })).toBeVisible()
})

test('ticket edit adds a version and history keeps the old one (AC18)', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/tickets')
  await page.getByLabel(/^Title/).fill('Version test ticket')
  await page.getByRole('button', { name: 'Save ticket' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Version test ticket' })).toBeVisible()
  await page.getByRole('button', { name: /Edit fields/ }).click()
  await page.getByLabel(/^Title/).fill('Version test ticket v2')
  await page.getByRole('button', { name: 'Save new version' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Version test ticket v2' })).toBeVisible()
  await page.getByRole('button', { name: 'View version 1' }).click()
  await expect(page.getByText('Version test ticket', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Restore as new version' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Version test ticket' })).toBeVisible()
  await expect(page.getByText(/Version 3 · manual/)).toBeVisible()
})

test('custom template: copy a built-in, edit, use it (FR-004)', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/tickets/templates')
  await page.getByRole('button', { name: 'Copy Development task', exact: true }).click()
  await expect(page.getByText(/Copied "Development task"/)).toBeVisible()
  await page.getByLabel(/^Template name/).fill('My task')
  await page.getByRole('button', { name: 'Save template' }).click()
  await expect(page.getByText('Saved "My task".')).toBeVisible()
  expect(await axe(page)).toEqual([])
  await page.goto('/tickets')
  await page.getByLabel('Template').selectOption({ label: 'My task (my template)' })
})

test('test cases: requirement check, suite, edit, export (AC06-AC08)', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/test-cases')
  await page.getByLabel(/^Suite name/).fill('Claim quantity')
  await page.getByLabel(/^Requirement text/).fill(
    'The system shall allow a claim quantity between 1 and 30.\nSearch results should load fast.',
  )
  await page.getByRole('button', { name: 'Check requirement' }).click()
  await expect(page.getByText('unclear: fast')).toBeVisible()
  expect(await axe(page)).toEqual([])

  await page.getByRole('button', { name: 'Create suite with draft cases' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Claim quantity' })).toBeVisible()
  await expect(page.getByText(/value = 31/).first()).toBeHidden() // inside a closed <details>
  await page.getByText(/TC-001/).first().click()
  await page.getByLabel('Review').first().selectOption('reviewed')
  await page.getByRole('button', { name: 'Save TC-001' }).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  await expect(page.getByText(/, 1 reviewed/)).toBeVisible()
  expect(await axe(page)).toEqual([])

  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Download Excel' }).click()
  expect((await download).suggestedFilename()).toMatch(/\.xlsx$/)
})

test('warns before leaving the ticket form with unsaved notes', async ({ page }) => {
  await page.goto('/tickets')
  await page.getByLabel('Rough notes').fill('price does not change when the service date changes')
  const messages: string[] = []
  page.once('dialog', (d) => {
    messages.push(d.message())
    void d.dismiss()
  })
  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect.poll(() => messages).toEqual(['You have unsaved changes. Leave this page and lose them?'])
  await expect(page).toHaveURL(/\/tickets$/)
  await expect(page.getByLabel('Rough notes')).toHaveValue(/service date/)
  page.once('dialog', (d) => void d.accept())
  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('ticket self-check: weak draft gets fixes with lesson links; the result goes stale after an edit', async ({
  page,
  consoleErrors,
}) => {
  void consoleErrors
  await page.goto('/tickets')
  await page.getByLabel(/^Title/).fill('Price not working')
  await page.getByLabel(/^Module/).fill('Claims')
  await page.getByLabel(/^Environment/).fill('UAT')
  await page.getByLabel(/^Actual Result/).fill('error')
  await page.getByRole('button', { name: 'Check my ticket' }).click()
  await expect(page.getByText(/\d+ to fix · \d+ tips? · \d+ done well/)).toBeVisible()
  await expect(page.getByText('The title is too general to search for.', { exact: false })).toBeVisible()
  await expect(page.getByRole('link', { name: /Lesson: Writing/ }).first()).toBeVisible()
  expect(await axe(page)).toEqual([])
  await page.getByLabel(/^Actual Result/).fill('Error 500 "internal" shown after Save')
  await expect(page.getByText(/edited since this check/)).toBeVisible()
  // Lesson links open in a new tab, so the unsaved draft stays where it is.
  const popup = page.waitForEvent('popup')
  await page.getByRole('link', { name: /Lesson: Browser DevTools/ }).click()
  const lesson = await popup
  await expect(lesson.getByRole('heading', { level: 1, name: /Browser DevTools/ })).toBeVisible()
  await expect(page.getByLabel(/^Actual Result/)).toHaveValue('Error 500 "internal" shown after Save')
})

test('dashboard shows the Due for review card', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Due for review' })).toBeVisible()
  await expect(page.getByText(/All caught up|Nothing yet|overdue|due today/).first()).toBeVisible()
  expect(await axe(page)).toEqual([])
})
