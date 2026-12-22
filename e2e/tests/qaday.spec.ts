import { expect, test } from './fixtures'
import type { Page } from '@playwright/test'
import fs from 'node:fs'

// The five everyday tools added in 0.13.0, driven with inputs whose correct output is known.

const fill = (page: Page, label: string, value: string) => page.getByLabel(label, { exact: true }).fill(value)
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const open = (page: Page, key: string) => page.goto(`/toolbox?tool=${key}`)
const tile = (page: Page, list: string, name: string) =>
  page.getByLabel(list).locator('div', { has: page.getByText(name, { exact: true }) }).locator('dd').first()

const HAR = JSON.stringify({
  log: {
    creator: { name: 'WebInspector', version: '537.36' },
    entries: [
      { startedDateTime: '2026-12-19T00:00:00.000Z', time: 120, _resourceType: 'fetch', request: { method: 'POST', url: 'https://app.test/api/claims?access_token=abc123', headers: [{ name: 'Authorization', value: 'Bearer secret-xyz' }], postData: { text: '{"claim":"C-1","password":"pw1"}' } }, response: { status: 500, statusText: 'Internal Server Error', headers: [], content: { mimeType: 'application/json', text: '{"error":"price missing"}' } }, timings: { wait: 110, receive: 10 } },
      { startedDateTime: '2026-12-19T00:00:01.000Z', time: 2400, _resourceType: 'fetch', request: { method: 'POST', url: 'https://app.test/api/claims?access_token=abc123', headers: [], postData: { text: '{"claim":"C-1","password":"pw1"}' } }, response: { status: 200, content: { mimeType: 'application/json', text: '{"ok":true}' } } },
      { startedDateTime: '2026-12-19T00:00:02.000Z', time: 20, _resourceType: 'image', request: { method: 'GET', url: 'https://app.test/logo.png', headers: [] }, response: { status: 200, content: { mimeType: 'image/png' } } },
    ],
  },
})

test('HAR analyser: failed, slow and repeated requests; secrets hidden; cleaned HAR', async ({ page, consoleErrors }) => {
  await open(page, 'har')
  await page.getByLabel('Load HAR file').setInputFiles({ name: 'recording.har', mimeType: 'application/json', buffer: Buffer.from(HAR) })
  await expect(tile(page, 'Recording summary', 'Requests')).toHaveText('3')
  await expect(tile(page, 'Recording summary', 'Failed')).toHaveText('1')
  await expect(tile(page, 'Recording summary', 'Server errors (5xx)')).toHaveText('1')
  await expect(tile(page, 'Recording summary', 'Sent more than once')).toHaveText('2')
  // starts on "Failed": only the 500 is listed
  await expect(page.getByRole('table', { name: 'Requests' }).getByRole('row')).toHaveCount(2)
  await page.getByRole('button', { name: /\/api\/claims\?access_token=HIDDEN/ }).click()
  const detail = page.getByRole('region', { name: 'Selected request' })
  await expect(detail).toContainText('500 Internal Server Error')
  await expect(detail).toContainText('Authorization')
  await expect(detail).toContainText('•••• (hidden)')
  await expect(detail).not.toContainText('secret-xyz')
  await expect(detail).not.toContainText('pw1')
  await expect(detail).toContainText('price missing')
  await page.getByRole('radio', { name: /^Slow/ }).check({ force: true })
  await expect(page.getByRole('table', { name: 'Requests' })).toContainText('2.40 s')
  const dl = page.waitForEvent('download')
  await click(page, 'Download cleaned HAR')
  const file = await (await dl).path()
  const text = fs.readFileSync(file, 'utf8') as string
  expect(text).not.toMatch(/secret-xyz|abc123|pw1|price missing/)
  expect(JSON.parse(text).log.entries.length).toBe(3)
  await page.getByLabel('Load HAR file').setInputFiles({ name: 'x.har', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') })
  await expect(page.getByText('This is not a HAR file: there is no log.entries list.')).toBeVisible()
  expect(consoleErrors).toEqual([])
})

test('table compare: rows matched by key regardless of order, changed cells, added and removed', async ({ page, consoleErrors }) => {
  await open(page, 'table-compare')
  await fill(page, 'A (before) (paste CSV or copied Excel cells)', 'claim_id,amount,status\nC-1,100.00,Approved\nC-2,250,Pending\nC-3,80,Denied')
  await fill(page, 'B (after) (paste CSV or copied Excel cells)', 'claim_id\tamount\tstatus\nC-2\t275\tApproved\nC-1\t100\tApproved\nC-4\t60\tPending')
  await expect(page.getByText('Chosen automatically because it is unique and filled in both: claim_id.')).toBeVisible()
  await expect(tile(page, 'Comparison summary', 'Same rows')).toHaveText('1')
  await expect(tile(page, 'Comparison summary', 'Changed rows')).toHaveText('1')
  await expect(tile(page, 'Comparison summary', 'Changed cells')).toHaveText('2')
  await expect(tile(page, 'Comparison summary', 'Only in A (removed)')).toHaveText('1')
  await expect(tile(page, 'Comparison summary', 'Only in B (added)')).toHaveText('1')
  const changes = page.getByRole('table', { name: 'Changed cells' })
  await expect(changes).toContainText('250')
  await expect(changes).toContainText('275')
  await page.getByLabel('Treat 100 and 100.00 as equal').uncheck()
  await expect(tile(page, 'Comparison summary', 'Changed rows')).toHaveText('2')
  await page.getByRole('radio', { name: 'Only in B (1)' }).check({ force: true })
  await expect(page.getByText(/C-4 — claim_id: C-4/)).toBeVisible()
  const dl = page.waitForEvent('download')
  await click(page, 'Download differences as CSV')
  const csv = fs.readFileSync(await (await dl).path(), 'utf8') as string
  expect(csv).toContain('Changed,C-2,amount,250,275')
  expect(csv).toContain('Only in A,C-3')
  expect(consoleErrors).toEqual([])
})

test('log viewer: stack traces kept together, level filter, repeated errors, secrets hidden', async ({ page, consoleErrors }) => {
  await open(page, 'log')
  const list = page.getByRole('list', { name: 'Log entries' })
  await expect(list.getByRole('listitem')).toHaveCount(6)
  await expect(page.getByRole('region', { name: 'Most repeated problems' })).toContainText('2×')
  await expect(list).not.toContainText('Secret123')
  await expect(list).not.toContainText('abcdef123456')
  await page.getByRole('button', { name: 'Show only ERROR' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(list).toContainText('PriceService.java:42')
  await page.getByLabel('Search (e.g. a claim or request ID)', { exact: true }).fill('C-1003')
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await page.getByRole('button', { name: 'all levels' }).click()
  await page.getByLabel('Search (e.g. a claim or request ID)', { exact: true }).fill('')
  await fill(page, 'From', '2026-12-19 08:00:04')
  await expect(list.getByRole('listitem')).toHaveCount(3)
  await fill(page, 'From', '19/12')
  await expect(page.getByText('YYYY-MM-DD HH:MM')).toBeVisible()
  await page.getByLabel('Hide passwords and tokens').uncheck()
  await fill(page, 'From', '')
  await expect(list).toContainText('Secret123')
  expect(consoleErrors).toEqual([])
})

test('upload test files: exact size, sizes around a limit, tricky files', async ({ page, consoleErrors }) => {
  await open(page, 'upload')
  await fill(page, 'Size', '2500')
  await page.getByLabel('Unit', { exact: true }).selectOption('B')
  let dl = page.waitForEvent('download')
  await click(page, 'Make and download')
  let d = await dl
  expect(d.suggestedFilename()).toBe('test-2500-bytes.pdf')
  let bytes: Buffer = fs.readFileSync(await d.path())
  expect(bytes.length).toBe(2500)
  expect(bytes.subarray(0, 8).toString('latin1')).toBe('%PDF-1.4')
  await expect(page.getByText('Made test-2500-bytes.pdf: 2.50 KB (2,500 bytes).')).toBeVisible()

  await page.getByRole('radio', { name: 'JPEG' }).check({ force: true })
  await fill(page, 'Size', '1')
  await page.getByLabel('Unit', { exact: true }).selectOption('MiB')
  dl = page.waitForEvent('download')
  await click(page, 'Make and download')
  bytes = fs.readFileSync(await (await dl).path())
  expect(bytes.length).toBe(1_048_576)
  expect([bytes[0], bytes[1], bytes[bytes.length - 2], bytes[bytes.length - 1]]).toEqual([0xff, 0xd8, 0xff, 0xd9])
  // the padded JPEG still decodes as an image
  const decoded = await page.evaluate(async (b64) => {
    const img = new Image()
    img.src = 'data:image/jpeg;base64,' + b64
    await img.decode()
    return [img.naturalWidth, img.naturalHeight]
  }, bytes.toString('base64'))
  expect(decoded).toEqual([8, 8])

  await expect(page.getByRole('table', { name: 'Files around the limit' }).getByRole('row')).toHaveCount(7)
  await page.getByRole('radio', { name: 'Text' }).check({ force: true })
  dl = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download 1 byte over (5 MB = 5000000 bytes)' }).click()
  expect(fs.statSync(await (await dl).path()).size).toBe(5_000_001)

  dl = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download A PDF named .jpg' }).click()
  d = await dl
  expect(d.suggestedFilename()).toBe('really-a-pdf.jpg')
  expect(fs.readFileSync(await d.path()).subarray(0, 5).toString()).toBe('%PDF-')
  dl = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download 0-byte file with a .pdf name' }).click()
  expect(fs.statSync(await (await dl).path()).size).toBe(0)
  expect(consoleErrors).toEqual([])
})

test('test session timer: charter, start/pause, tagged notes, report, kept after reload, save to Knowledge', async ({ page, consoleErrors }) => {
  await open(page, 'session')
  await page.evaluate(() => localStorage.removeItem('qa-companion.test-session.v1'))
  await page.reload()
  await fill(page, 'Mission', 'Explore claim pricing with backdated service dates')
  await fill(page, 'Area or module', 'Claims')
  await page.getByLabel('Time box').selectOption('15')
  await click(page, 'Start')
  await expect(page.getByLabel('Time spent')).not.toHaveText('0:00', { timeout: 3000 })
  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  await note.fill('b: price not refreshed after date change')
  await note.press('Enter')
  await note.fill('q: which price table applies?')
  await note.press('Enter')
  await page.getByRole('radio', { name: 'Idea' }).check({ force: true })
  await note.fill('try the oldest allowed date')
  await click(page, 'Add note')
  await click(page, 'Pause')
  await expect(page.getByText(/left of 15 minutes · paused/)).toBeVisible()
  const notes = page.getByRole('list', { name: 'Session notes' })
  await expect(notes.getByRole('listitem')).toHaveCount(3)
  const report = page.getByLabel('Session report')
  await expect(report).toContainText('# Test session: Explore claim pricing with backdated service dates')
  await expect(report).toContainText('**Notes**: 1 bug, 1 question, 1 idea')
  await expect(report).toContainText('## Bug')
  await page.getByRole('radio', { name: 'Jira wiki' }).check({ force: true })
  await expect(report).toContainText('h3. Question')

  await page.reload()
  await expect(page.getByLabel('Mission', { exact: true })).toHaveValue('Explore claim pricing with backdated service dates')
  await expect(notes.getByRole('listitem')).toHaveCount(3)
  await click(page, 'Resume')
  await click(page, 'End session')
  await expect(page.getByText(/· ended/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toHaveCount(0)
  await click(page, 'Save to Knowledge')
  await expect(page.getByText('Saved to Knowledge.')).toBeVisible()
  const items = await (await page.request.get('/api/v1/knowledge')).json()
  expect(items.items.some((k: { title: string; module: string }) => k.title.includes('Explore claim pricing') && k.module === 'Claims')).toBe(true)
  page.once('dialog', (d) => d.accept())
  await click(page, 'New session')
  await expect(page.getByText('No notes yet.')).toBeVisible()
  expect(consoleErrors).toEqual([])
})
