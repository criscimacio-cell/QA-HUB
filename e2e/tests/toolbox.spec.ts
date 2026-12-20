import { expect, test } from './fixtures'
import type { Page } from '@playwright/test'

// Every Toolbox tool, driven in the real browser with inputs whose correct output is known.
// Before this file only JSON format and the SQL playground were exercised end to end.

const fill = (page: Page, label: string, value: string) => page.getByLabel(label, { exact: true }).fill(value)
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const open = (page: Page, key: string) => page.goto(`/toolbox?tool=${key}`)

test('test design tools: boundary values, dates, pairwise, edge inputs, test patients', async ({ page }) => {
  await open(page, 'boundary')
  await fill(page, 'Minimum allowed', '0.01')
  await fill(page, 'Maximum allowed', '9999.99')
  await fill(page, 'Step', '0.01')
  const boundary = page.getByRole('table', { name: 'Boundary values' })
  for (const v of ['0.00', '0.01', '0.02', '9999.98', '9999.99', '10000.00']) await expect(boundary).toContainText(v)
  await fill(page, 'Minimum allowed', '10')
  await fill(page, 'Maximum allowed', '5')
  await expect(page.getByText('Minimum must not be greater than maximum.')).toBeVisible()

  await open(page, 'dates')
  await expect(page.getByText('Age on 2026-02-28: 17 full years.')).toBeVisible()
  await expect(page.getByText('From A to B: 322 days (323 if both dates count).')).toBeVisible()
  await expect(page.getByText(/A \+ 1 months: 2026-02-28/)).toBeVisible()
  await expect(page.getByRole('table', { name: 'Period boundary dates' })).toContainText('2027-01-01')

  await open(page, 'pairwise')
  await expect(page.getByRole('status')).toHaveText('10 rows instead of 54 for every combination.')
  const rows = await page.getByRole('table', { name: 'Pairwise combinations' }).locator('tbody tr').allInnerTexts()
  const cells = rows.map((r) => r.split('\t').slice(1))
  const values = [['Gold', 'Silver', 'Bronze'], ['Clerk', 'Nurse', 'Admin'], ['Web', 'Mobile'], ['Past', 'Today', 'Future']]
  for (let i = 0; i < values.length; i++)
    for (let j = i + 1; j < values.length; j++)
      for (const a of values[i])
        for (const b of values[j]) expect(cells.some((c) => c[i] === a && c[j] === b), `${a} + ${b}`).toBe(true)
  await fill(page, 'Parameters', 'Only one line')
  await expect(page.getByText(/Line 1: write it as/)).toBeVisible()

  await open(page, 'edge')
  await fill(page, "Field's maximum length", '5')
  await expect(page.getByRole('table', { name: 'Edge-case inputs' })).toContainText('6 characters (one over the limit)')
  await fill(page, 'Text to check', 'Peña Jr.')
  await expect(page.getByText('Characters: 8')).toBeVisible()
  await expect(page.getByText('Bytes in UTF-8 (what many databases count): 9')).toBeVisible()

  await open(page, 'synthetic')
  await fill(page, 'How many (max 1000)', '200')
  await fill(page, 'Seed', '7')
  const csv = ((await page.locator('pre[aria-label="CSV"]').textContent()) ?? '').trim().split(/\r?\n/)
  expect(csv[0]).toBe('patient_id,name,birth_date,sex,plan,plan_end')
  expect(csv).toHaveLength(201)
  for (const line of csv.slice(1)) {
    const [id, , birth, , plan, end] = line.split(',')
    expect(id).toMatch(/^TEST-\d{5}$/)
    if (!plan) expect(end, line).toBe('')
    if (end) expect(end > birth, line).toBe(true)
  }
})

test('API and log tools: cURL, JSON, JSON compare, XML, JWT, timestamps, HTTP, Base64/URL', async ({ page, consoleErrors }) => {
  await open(page, 'curl')
  await fill(
    page,
    'cURL command',
    `curl 'https://test.example/api/v1/members/TEST-1?x=1' -X POST -H 'Authorization: Bearer abcdefghijklmnop' ` +
      `-H 'Cookie: sid=secret123' --data-raw '{"memberId":"TEST-1","password":"hunter2"}'`,
  )
  const req = page.getByLabel('Request for the ticket')
  await expect(req).toContainText('POST https://test.example/api/v1/members/TEST-1')
  await expect(req).toContainText('x = 1')
  await expect(req).not.toContainText('abcdefghijklmnop')
  await expect(req).not.toContainText('secret123')
  await expect(req).not.toContainText('hunter2')

  await open(page, 'json')
  await fill(page, 'JSON', '{"a": {"b": 1}}')
  await click(page, 'Minify')
  await expect(page.getByLabel('Result')).toHaveText('{"a":{"b":1}}')
  await fill(page, 'JSON', '{bad')
  await click(page, 'Format')
  await expect(page.getByText(/line 1/)).toHaveCount(1) // line and column said once, not twice
  await expect(page.getByText(/\(line 1.*\(line 1/)).toHaveCount(0)

  await open(page, 'json-compare')
  await fill(page, 'Left (e.g. expected)', '{"a":1,"b":{"c":[1,2]},"d":"x"}')
  await fill(page, 'Right (e.g. actual)', '{"b":{"c":[1,3]},"a":1,"e":true}')
  await click(page, 'Compare')
  await expect(page.getByText('3 differences')).toBeVisible()
  for (const path of ['$.b.c[1]', '$.d', '$.e']) await expect(page.getByRole('cell', { name: path, exact: true })).toBeVisible()

  await open(page, 'xml')
  await fill(page, 'XML', '<a><b x="1">t</b><c/></a>')
  await click(page, 'Format')
  await expect(page.getByLabel('Result')).toHaveText('<a>\n  <b x="1">t</b>\n  <c/>\n</a>')
  await fill(page, 'XML', '<a><b></a>')
  await click(page, 'Format')
  await expect(page.getByText(/^Not valid XML: /)).toBeVisible()
  await expect(page.getByText(/This page contains/)).toHaveCount(0)

  await open(page, 'jwt')
  await fill(
    page,
    'Token',
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJURVNULTAwMSIsImV4cCI6MTc5OTk5OTk5OX0.c2ln',
  )
  await expect(page.getByLabel('Payload')).toContainText('"sub": "TEST-001"')
  await expect(page.getByText(/exp: 2027-01-15T07:59:59Z/)).toBeVisible()

  await open(page, 'timestamp')
  await fill(page, 'Timestamp or date', '1766131200000')
  await expect(page.getByText('Read as Unix time in milliseconds.')).toBeVisible()
  await expect(page.getByRole('table', { name: 'Converted time' })).toContainText('2025-12-19T08:00:00.000Z')
  await expect(page.getByRole('table', { name: 'Converted time' })).toContainText('19 December 2025 at 16:00:00')
  await fill(page, 'Timestamp or date', '2026-12-19 08:00')
  await expect(page.getByText(/No time zone given/)).toBeVisible()

  await open(page, 'http')
  await fill(page, 'Filter', '422')
  await expect(page.getByRole('cell', { name: 'Unprocessable Content' })).toBeVisible()

  await open(page, 'encode')
  await fill(page, 'Text', 'Peña & Co/?')
  await click(page, 'Base64 encode')
  await expect(page.getByLabel('Result')).toHaveText('UGXDsWEgJiBDby8/')
  await fill(page, 'Text', 'UGXDsWEgJiBDby8/')
  await click(page, 'Base64 decode')
  await expect(page.getByLabel('Result')).toHaveText('Peña & Co/?')
  await fill(page, 'Text', 'a b&c=ñ')
  await click(page, 'URL encode')
  await expect(page.getByLabel('Result')).toHaveText('a%20b%26c%3D%C3%B1')
  await fill(page, 'Text', '%E0%A4%A')
  await click(page, 'URL decode')
  await expect(page.getByText(/Not valid URL encoding/)).toBeVisible()
  expect(consoleErrors).toEqual([])
})

test('data tools: SQL playground, CSV, diff, regex, SHA-256', async ({ page, consoleErrors }) => {
  await open(page, 'sql')
  await fill(page, 'SQL', 'DELETE FROM claims')
  await click(page, 'Run')
  await expect(page.getByText('Done. 8 rows changed (in the throwaway copy).')).toBeVisible()
  await fill(page, 'SQL', 'SELECT COUNT(*) AS n FROM claims')
  await click(page, 'Run')
  await expect(page.getByText('1 row', { exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: '8', exact: true })).toBeVisible() // the delete was thrown away
  await fill(page, 'SQL', 'SELECT * FROM nope')
  await click(page, 'Run')
  await expect(page.getByText('no such table: nope')).toBeVisible()
  consoleErrors.splice(0, consoleErrors.length, ...consoleErrors.filter((e) => !e.includes('status of 422')))

  await open(page, 'csv')
  await fill(page, 'CSV text', 'id,name,note\n1,"Cruz, Ana","said ""hi"""')
  await expect(page.getByText('1 data row', { exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Cruz, Ana' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'said "hi"' })).toBeVisible()
  await fill(page, 'CSV text', 'a,b\n"unterminated,1')
  await expect(page.getByText(/opened but never closed/)).toBeVisible()

  await open(page, 'diff')
  await fill(page, 'Before', 'a\nb\nc')
  await fill(page, 'After', 'a\nB\nc\nd')
  await click(page, 'Compare')
  await expect(page.getByLabel('Differences')).toHaveText(/- b\s*\+ B[\s\S]*\+ d/)

  await open(page, 'regex')
  await fill(page, 'Pattern', '^TEST-\\d{3}$')
  await fill(page, 'Flags', 'm')
  await fill(page, 'Test text', 'TEST-001\nTEST-1\nTEST-999')
  await expect(page.getByText('2 matches')).toBeVisible()
  await expect(page.getByText('at 16: “TEST-999”')).toBeVisible()

  await open(page, 'hash')
  await fill(page, 'Text', 'abc')
  await expect(page.locator('pre[aria-label="SHA-256"]')).toHaveText(
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  )
  expect(consoleErrors).toEqual([])
})

test('redact screenshot: load an image, draw a box, the download is black there and unchanged elsewhere', async ({
  page,
  consoleErrors,
}) => {
  await open(page, 'redact')
  // A 400x200 white PNG with red text, made in the page so no fixture file is needed.
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 400
    c.height = 200
    const x = c.getContext('2d')!
    x.fillStyle = '#fff'
    x.fillRect(0, 0, 400, 200)
    x.fillStyle = '#f00'
    x.font = '30px sans-serif'
    x.fillText('TEST-12345', 20, 60)
    return c.toDataURL('image/png').split(',')[1]
  })
  await page.locator('input[type=file]').setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
  const canvas = page.getByLabel('Screenshot being redacted')
  await expect(canvas).toBeVisible()
  const box = (await canvas.boundingBox())!
  const sx = box.width / 400
  const sy = box.height / 200
  await page.mouse.move(box.x + 10 * sx, box.y + 20 * sy)
  await page.mouse.down()
  await page.mouse.move(box.x + 250 * sx, box.y + 80 * sy, { steps: 5 })
  await page.mouse.up()
  await expect(page.getByText(/1 boxes drawn/)).toBeVisible()

  const [download] = await Promise.all([page.waitForEvent('download'), click(page, 'Download redacted PNG')])
  expect(download.suggestedFilename()).toBe('redacted-screenshot.png')
  const fs = await import('node:fs/promises')
  const bytes = await fs.readFile((await download.path())!)
  const pixels = await page.evaluate(async (b64) => {
    const img = new Image()
    img.src = `data:image/png;base64,${b64}`
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.width
    c.height = img.height
    const x = c.getContext('2d')!
    x.drawImage(img, 0, 0)
    const at = (a: number, b: number) => Array.from(x.getImageData(a, b, 1, 1).data)
    return { size: [img.width, img.height], text: at(40, 50), inside: at(200, 70), outside: at(350, 150) }
  }, bytes.toString('base64'))
  expect(pixels.size).toEqual([400, 200]) // full resolution, not the on-screen size
  expect(pixels.text).toEqual([0, 0, 0, 255])
  expect(pixels.inside).toEqual([0, 0, 0, 255])
  expect(pixels.outside).toEqual([255, 255, 255, 255])

  // A wrong file type is refused and the previous screenshot is no longer shown.
  await page.locator('input[type=file]').setInputFiles({ name: 'x.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') })
  await expect(page.getByText('Choose a PNG, JPEG or WebP image.')).toBeVisible()
  await expect(canvas).toHaveCount(0)
  expect(consoleErrors).toEqual([])
})
