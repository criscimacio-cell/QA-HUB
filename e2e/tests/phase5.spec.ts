import AxeBuilder from '@axe-core/playwright'
import { expect, test, settle } from './fixtures'

async function axe(page: import('@playwright/test').Page) {
  // Scanned from the top: after scrolling, the sticky header partly covers the first row of tool
  // buttons and axe would count them as too small (target-size), which is a scroll state, not a defect.
  await page.evaluate(() => window.scrollTo(0, 0))
  await settle(page)
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}

test('toolbox: JSON, SQL playground with a blocked escape (AC23)', async ({ page, consoleErrors }) => {
  await page.goto('/toolbox?tool=json')
  expect(await axe(page)).toEqual([])
  await page.getByRole('textbox', { name: 'JSON' }).fill('{"b":2,"a":[1,2]}')
  await expect(page.getByLabel('Result', { exact: true })).toContainText('"a": [')
  expect(await axe(page)).toEqual([])

  await page.getByRole('button', { name: 'SQL playground' }).click()
  await page.getByRole('button', { name: 'Run' }).click()
  await expect(page.getByText(/^\d+ rows? · \d+ ms$/)).toBeVisible()
  await page.getByRole('textbox', { name: 'SQL' }).fill("ATTACH DATABASE 'x.db' AS x")
  await page.getByRole('button', { name: 'Run' }).click()
  await expect(page.getByText(/Not allowed in the playground/)).toBeVisible()
  consoleErrors.splice(0, consoleErrors.length, ...consoleErrors.filter((e) => !e.includes('status of 422')))
  expect(await axe(page)).toEqual([])
})

test('knowledge: add a note, find it from the header search, ask falls back without AI (AC10)', async ({ page, consoleErrors }) => {
  await page.goto('/knowledge')
  expect(await axe(page)).toEqual([])
  await page.getByLabel(/^Title/).fill('Eligibility rules')
  await page.getByLabel('Text', { exact: true }).fill('Coverage ends on the plan end date, inclusive.')
  await page.getByRole('button', { name: 'Save note' }).click()
  await expect(page.getByRole('link', { name: 'Eligibility rules' })).toBeVisible()

  await page.getByLabel('Question').fill('when does coverage end')
  await page.getByRole('button', { name: 'Ask' }).click()
  await expect(page.getByText(/Showing matching sources instead/)).toBeVisible()
  await expect(page.getByText('[K1]')).toBeVisible()
  consoleErrors.splice(0, consoleErrors.length, ...consoleErrors.filter((e) => !e.includes('status of 503')))

  await page.getByRole('searchbox', { name: 'Search everything' }).fill('coverage')
  await page.keyboard.press('Enter')
  await expect(page.getByText(/results? for “coverage”/)).toBeVisible()
  expect(await axe(page)).toEqual([])
  await page.getByRole('link', { name: 'Eligibility rules' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Eligibility rules' })).toBeVisible()
})

test('ticket attachment, backup with attachments, restore (AC09)', async ({ page, consoleErrors }) => {
  await page.goto('/tickets')
  await page.getByLabel(/^Title/).fill('Restore check ticket')
  await page.getByRole('button', { name: 'Save ticket' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Restore check ticket' })).toBeVisible()

  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  )
  await page.getByLabel('Add a file').setInputFiles({ name: 'screen.png', mimeType: 'image/png', buffer: png })
  await expect(page.getByRole('link', { name: 'screen.png' })).toBeVisible()
  expect(await axe(page)).toEqual([])
  await page.getByRole('button', { name: 'Describe with AI: screen.png' }).click()
  await expect(page.getByText(/Describe the file in your own words/)).toBeVisible()
  consoleErrors.splice(0, consoleErrors.length, ...consoleErrors.filter((e) => !e.includes('status of 503')))

  await page.goto('/settings')
  const restoreButtons = page.getByRole('button', { name: /^Restore / })
  await expect(page.getByText('No backups yet.').or(restoreButtons.first())).toBeVisible() // list loaded
  const before = await restoreButtons.count()
  await page.getByRole('button', { name: 'Create backup now' }).click()
  await expect(restoreButtons).toHaveCount(before + 1)

  // Change data after the backup, then restore it.
  await page.goto('/tickets')
  await page.getByLabel(/^Title/).fill('Made after the backup')
  await page.getByRole('button', { name: 'Save ticket' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Made after the backup' })).toBeVisible()

  await page.goto('/settings')
  page.once('dialog', (d) => void d.accept())
  await page.getByRole('button', { name: /^Restore / }).first() /* newest first */.click()
  await expect(page.getByText(/Restored\. Your previous data was kept/)).toBeVisible()
  await page.goto('/tickets')
  await expect(page.getByRole('link', { name: 'Restore check ticket' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Made after the backup' })).toHaveCount(0)
})
