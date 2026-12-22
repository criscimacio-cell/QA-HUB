import { expect, test, settle } from './fixtures'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

// Every Toolbox tool, driven in the real browser with inputs whose correct output is known.
// Before this file only JSON format and the SQL playground were exercised end to end.

const fill = (page: Page, label: string, value: string) => page.getByLabel(label, { exact: true }).fill(value)
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const open = (page: Page, key: string) => page.goto(`/toolbox?tool=${key}`)

test('test design tools: boundary values, dates, pairwise, edge inputs, test patients', async ({ page, consoleErrors }) => {
  await open(page, 'boundary')
  await fill(page, 'Minimum allowed', '0.01')
  await fill(page, 'Maximum allowed', '9999.99')
  await fill(page, 'Step', '0.01')
  const boundary = page.getByRole('table', { name: 'Boundary values' })
  for (const v of ['0.00', '0.01', '0.02', '9999.98', '9999.99', '10000.00']) await expect(boundary).toContainText(v)
  await expect(page.getByRole('table', { name: 'Also test' })).toContainText('5000.005')
  // "less than 10000.00": the maximum itself is not allowed.
  await page.getByRole('group', { name: 'The maximum itself is' }).getByRole('radio', { name: 'Not allowed' }).check({ force: true })
  await expect(page.getByText(/Allowed: 0\.01 to 9999\.98/)).toBeVisible()
  await page.getByRole('radio', { name: 'Text length' }).check({ force: true })
  await fill(page, 'Minimum allowed', '1')
  await fill(page, 'Maximum allowed', '10')
  await expect(boundary).toContainText('10 characters')
  await expect(boundary).toContainText('11 characters')
  await page.getByRole('radio', { name: 'Test cases' }).check({ force: true })
  await page.getByRole('radio', { name: 'Number' }).check({ force: true })
  await fill(page, 'Minimum allowed', '10')
  await fill(page, 'Maximum allowed', '5')
  await expect(page.getByText('Minimum must not be greater than maximum.')).toBeVisible()

  await open(page, 'dates')
  await expect(page.getByRole('status').filter({ hasText: 'Age on' })).toHaveText('Age on 2026-02-28: 17 full years. Exactly 17 years, 11 months and 30 days.')
  await expect(page.getByText('From A to B: 322 days (323 if both dates count).')).toBeVisible()
  await expect(page.getByText(/A \+ 1 months: 2026-02-28/)).toBeVisible()
  await fill(page, 'Date A', '2026-12-21')
  await fill(page, 'Date B', '2027-01-01')
  await fill(page, 'Holidays (YYYY-MM-DD, one per line or separated by commas)', '2026-12-25, 2026-12-30, 2026-12-31')
  await expect(page.getByText(/Working days after A up to B: 6 \(Monday to Friday, minus 3 holidays\)/)).toBeVisible()
  await fill(page, 'Amount to add to A', '4')
  await page.getByRole('radio', { name: 'Working days' }).check({ force: true })
  await expect(page.getByText(/A \+ 4 working days: 2026-12-28/)).toBeVisible()
  await fill(page, 'Start date', '2027-12-15')
  await fill(page, 'End date', '2028-03-10')
  const period = page.getByRole('table', { name: 'Period boundary dates' })
  await expect(period).toContainText('29 February inside the period')
  await expect(period).toContainText('2028-03-11')

  await open(page, 'pairwise')
  await expect(page.getByRole('status')).toHaveText(/^(9|10) rows instead of 54 for every combination\.$/)
  await expect(page.getByText(/checked: every pair appears at least once/)).toBeVisible()
  const values = [['Gold', 'Silver', 'Bronze'], ['Clerk', 'Nurse', 'Admin'], ['Web', 'Mobile'], ['Past', 'Today', 'Future']]
  const readRows = async () =>
    (await page.getByRole('table', { name: 'Pairwise combinations' }).locator('tbody tr').allInnerTexts()).map((r) => r.split('\t').slice(1))
  let cells = await readRows()
  for (let i = 0; i < values.length; i++)
    for (let j = i + 1; j < values.length; j++)
      for (const a of values[i])
        for (const b of values[j]) expect(cells.some((c) => c[i] === a && c[j] === b), `${a} + ${b}`).toBe(true)
  await fill(page, 'Never together (optional)', 'Plan = Bronze & Channel = Mobile')
  await expect(page.getByText(/1 left out by the rules/)).toBeVisible()
  cells = await readRows()
  expect(cells.some((c) => c[0] === 'Bronze' && c[2] === 'Mobile')).toBe(false)
  await page.getByRole('radio', { name: 'Triple (3-wise)' }).check({ force: true })
  await expect(page.getByText(/checked: every triple appears at least once/)).toBeVisible()
  await fill(page, 'Never together (optional)', 'Plan = Platinum & Role = Clerk')
  await expect(page.getByText(/has no value "Platinum"/)).toBeVisible()
  await fill(page, 'Parameters', 'Only one line')
  await expect(page.getByText(/Line 1: write it as/)).toBeVisible()

  await open(page, 'edge')
  await fill(page, "Field's maximum length", '5')
  await expect(page.getByRole('table', { name: 'Edge-case inputs' })).toContainText('6 characters (one over the limit)')
  await page.getByLabel('Field type').selectOption('email')
  await expect(page.getByRole('table', { name: 'Edge-case inputs' })).toContainText('test.patient+claims@example.test')
  await fill(page, 'Length', '12')
  await expect(page.getByLabel('Generated text', { exact: true })).toHaveText('*3*5*7*9*12*')
  await fill(page, 'Text to check', 'Peña Jr.\u200b')
  await expect(page.getByText('Characters: 9')).toBeVisible()
  await expect(page.getByText('Bytes in UTF-8 (what many databases count): 12')).toBeVisible()
  await expect(page.getByText(/Hidden characters found: zero-width space/)).toBeVisible()
  await expect(page.getByLabel('Shown with hidden characters marked', { exact: true })).toHaveText('Peña Jr.⟦ZWSP⟧')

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
  await page.getByLabel('email', { exact: true }).check()
  await page.getByLabel('status', { exact: true }).check()
  await page.getByRole('radio', { name: 'SQL INSERT' }).check({ force: true })
  const sql = page.locator('pre[aria-label="SQL INSERT"]')
  await expect(sql).toContainText("INSERT INTO test_patients (patient_id, name, birth_date, sex, plan, plan_end, email, status) VALUES ('TEST-00000'")
  await expect(sql).toContainText("O''Brien")
  await page.getByRole('radio', { name: 'JSON' }).check({ force: true })
  const json = JSON.parse((await page.locator('pre[aria-label="JSON"]').textContent()) ?? '[]')
  expect(json).toHaveLength(200)
  expect(json[1].email).toBe('test.patient2@example.test')
  expect(consoleErrors).toEqual([])
})

test('API and log tools: cURL, JSON, JSON compare, XML, JWT, timestamps, HTTP, Base64/URL', async ({ page, consoleErrors }) => {
  await open(page, 'curl')
  await fill(
    page,
    'cURL command',
    `curl 'https://test.example/api/v1/members/TEST-1?x=1' -X POST -H 'Authorization: Bearer abcdefghijklmnop' ` +
      `-H 'Cookie: sid=secret123' -H 'sec-ch-ua: "Chromium"' --data-raw '{"memberId":"TEST-1","password":"hunter2"}'`,
  )
  const req = page.getByLabel('Request for the ticket', { exact: true })
  await expect(req).toContainText('POST https://test.example/api/v1/members/TEST-1')
  await expect(req).toContainText('x = 1')
  await expect(req).not.toContainText('abcdefghijklmnop')
  await expect(req).not.toContainText('secret123')
  await expect(req).not.toContainText('hunter2')
  await expect(req).not.toContainText('sec-ch-ua')
  await expect(page.getByText('1 browser headers left out')).toBeVisible()
  await page.getByRole('radio', { name: 'Clean cURL' }).check({ force: true })
  await expect(req).toContainText("curl -X POST 'https://test.example/api/v1/members/TEST-1?x=1'")
  await expect(req).not.toContainText('hunter2')

  await open(page, 'json')
  await fill(page, 'JSON', '{"b": 2, "a": {"c": [1, 2]}}')
  await expect(page.getByText('Valid JSON.')).toBeVisible()
  await page.getByRole('radio', { name: 'Minify' }).check({ force: true })
  await expect(page.getByLabel('Result', { exact: true })).toHaveText('{"b":2,"a":{"c":[1,2]}}')
  await page.getByLabel('Sort keys A–Z').check()
  await expect(page.getByLabel('Result', { exact: true })).toHaveText('{"a":{"c":[1,2]},"b":2}')
  await fill(page, 'Path query', '$.a.c[-1]')
  await expect(page.getByLabel('1 match', { exact: true })).toHaveText('$.a.c[1] = 2')
  await fill(page, 'JSON', '{"a": 1,\n "b": }')
  await expect(page.getByText(/line 2/)).toBeVisible()
  await expect(page.getByLabel('Result', { exact: true })).toHaveCount(0)

  await open(page, 'json-compare')
  await fill(page, 'Left (e.g. expected)', '{"a":1,"b":{"c":[1,2]},"d":"x","n":1}')
  await fill(page, 'Right (e.g. actual)', '{"b":{"c":[1,3]},"a":1,"e":true,"n":"1"}')
  await click(page, 'Compare')
  await expect(page.getByText('4 differences')).toBeVisible()
  for (const path of ['$.b.c[1]', '$.d', '$.e', '$.n']) await expect(page.getByRole('cell', { name: path, exact: true })).toBeVisible()
  await page.getByLabel('Treat 1 and "1" as equal').check()
  await fill(page, 'Ignore these keys', 'd, e')
  await expect(page.getByText('1 differences')).toBeVisible()

  await open(page, 'xml')
  await page.getByRole('textbox', { name: 'XML', exact: true }).fill('<?xml version="1.0"?><a><b x="1">t</b><c/></a>')
  await expect(page.getByText('Well-formed XML.')).toBeVisible()
  await expect(page.getByLabel('Result', { exact: true })).toHaveText('<?xml version="1.0"?>\n<a>\n  <b x="1">t</b>\n  <c/>\n</a>')
  await fill(page, 'XPath', '//b/@x')
  await expect(page.getByText(/^1 (result|match)/)).toBeVisible()
  await page.getByRole('textbox', { name: 'XML', exact: true }).fill('<a><b></a>')
  await expect(page.getByText(/^Not valid XML: /)).toBeVisible()
  await expect(page.getByText(/This page contains/)).toHaveCount(0)

  await open(page, 'jwt')
  // The jwt.io sample token, signed with the documented test secret.
  await fill(
    page,
    'Token',
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c',
  )
  await expect(page.getByLabel('Payload JSON', { exact: true })).toContainText('"name": "John Doe"')
  await expect(page.getByText('No exp claim: this token never expires.')).toBeVisible()
  await expect(page.getByText(/signature is NOT verified/)).toBeVisible()
  await fill(page, 'Secret', 'wrong-secret')
  await click(page, 'Verify signature')
  await expect(page.getByText('Signature does NOT match this secret.')).toBeVisible()
  await fill(page, 'Secret', 'your-256-bit-secret')
  await click(page, 'Verify signature')
  await expect(page.getByText('Signature matches this secret.')).toBeVisible()

  await open(page, 'timestamp')
  await fill(page, 'Timestamp or date', '1766131200000')
  await expect(page.getByText(/Read as Unix time in milliseconds\./)).toBeVisible()
  await expect(page.getByRole('table', { name: 'Converted time' })).toContainText('2025-12-19T08:00:00.000Z')
  await expect(page.getByRole('table', { name: 'Converted time' })).toContainText('19 December 2025 at 16:00:00')
  await fill(page, 'Timestamp or date', '2026-12-19 08:00')
  await expect(page.getByText(/No time zone given/)).toBeVisible()
  await fill(page, 'Timestamp or date', '1766131200\n1766131260')
  await expect(page.getByText('2 timestamps')).toBeVisible()

  await open(page, 'http')
  await fill(page, 'Filter', '422')
  await expect(page.getByRole('cell', { name: 'Unprocessable Content' })).toBeVisible()

  await open(page, 'encode')
  await fill(page, 'Text', 'Peña & Co/?')
  await expect(page.getByLabel('Result', { exact: true })).toHaveText('UGXDsWEgJiBDby8/')
  await page.getByLabel('URL-safe (- and _, no padding)').check()
  await expect(page.getByLabel('Result', { exact: true })).toHaveText('UGXDsWEgJiBDby8_')
  await page.getByRole('radio', { name: 'Decode' }).check({ force: true })
  await fill(page, 'Base64 (or a data: URI)', 'UGXDsWEgJiBDby8/')
  await expect(page.getByLabel('Result', { exact: true })).toHaveText('Peña & Co/?')
  // A Base64 PDF is recognised as a file, not shown as garbage text.
  await fill(page, 'Base64 (or a data: URI)', 'JVBERi0xLjQKJcfsj6IK')
  await expect(page.getByRole('button', { name: /Download decoded file/ })).toBeVisible()
  await page.getByRole('radio', { name: 'URL', exact: true }).check({ force: true })
  await page.getByRole('radio', { name: 'Encode' }).check({ force: true })
  await fill(page, 'Text', 'a b&c=ñ')
  await expect(page.getByLabel('Result', { exact: true })).toHaveText('a%20b%26c%3D%C3%B1')
  await page.getByRole('radio', { name: 'Decode' }).check({ force: true })
  await fill(page, 'Encoded text', '%E0%A4%A')
  await expect(page.getByText(/Not valid URL encoding/)).toBeVisible()
  expect(consoleErrors).toEqual([])
})

test('data tools: SQL playground, CSV, diff, regex, hash', async ({ page, consoleErrors }) => {
  await open(page, 'sql')
  await fill(page, 'SQL', 'DELETE FROM claims')
  await click(page, 'Run')
  await expect(page.getByText('Done. 8 rows changed (in the throwaway copy).')).toBeVisible()
  await fill(page, 'SQL', 'SELECT COUNT(*) AS n FROM claims')
  await page.getByLabel('SQL', { exact: true }).press('Control+Enter')
  await expect(page.getByText(/^1 row · \d+ ms$/)).toBeVisible()
  await expect(page.getByRole('cell', { name: '8', exact: true })).toBeVisible() // the delete was thrown away
  await fill(page, 'SQL', 'SELECT * FROM nope')
  await click(page, 'Run')
  await expect(page.getByText('no such table: nope')).toBeVisible()
  await expect(page.getByLabel('Recent queries')).toContainText('SELECT COUNT(*) AS n FROM claims')
  consoleErrors.splice(0, consoleErrors.length, ...consoleErrors.filter((e) => !e.includes('status of 422')))

  await open(page, 'csv')
  await fill(page, 'CSV text', 'id;name;note\n1;"Cruz; Ana";"said ""hi"""\n2;;x\n2;;x')
  await expect(page.getByLabel('Delimiter')).toHaveValue(/;|semicolon|auto/)
  await expect(page.getByRole('cell', { name: 'Cruz; Ana' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'said "hi"' })).toBeVisible()
  await expect(page.getByText(/1 duplicate row/)).toBeVisible()
  await fill(page, 'Search rows', 'cruz')
  await expect(page.getByRole('cell', { name: 'x', exact: true })).toHaveCount(0)
  await fill(page, 'CSV text', 'a,b\n"unterminated,1')
  await expect(page.getByText(/opened but never closed/)).toBeVisible()

  await open(page, 'diff')
  await fill(page, 'Before', 'a\nb total\nc')
  await fill(page, 'After', 'a\nb TOTAL\nc\nd')
  await click(page, 'Compare')
  const diff = page.getByLabel('Differences')
  await expect(diff).toContainText('removed: b total')
  await expect(diff).toContainText('added: d')
  await expect(page.getByText('1 changed')).toBeVisible()
  await page.getByLabel('Ignore case').check()
  await expect(page.getByText('0 changed')).toBeVisible()

  await open(page, 'regex')
  await fill(page, 'Pattern', '^TEST-(?<n>\\d{3})$')
  await page.getByLabel('m: ^ $ per line').check()
  await fill(page, 'Test text', 'TEST-001\nTEST-1\nTEST-999')
  await expect(page.getByText('2 matches')).toBeVisible()
  const matches = page.getByRole('table', { name: 'Matches' })
  await expect(matches).toContainText('"TEST-999"')
  await expect(matches).toContainText('"999"')
  await fill(page, 'Replace with (optional)', 'ID-$<n>')
  await expect(page.getByLabel('After replace', { exact: true })).toHaveText('ID-001\nTEST-1\nID-999')

  await open(page, 'hash')
  await fill(page, 'Text', 'abc')
  await expect(page.getByLabel('SHA-256 result')).toHaveText('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  await expect(page.getByLabel('MD5 result')).toHaveText('900150983cd24fb0d6963f7d28e17f72')
  await fill(page, 'Expected checksum (optional)', 'BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD')
  await expect(page.getByText(/Matches the SHA-256/)).toBeVisible()
  expect(consoleErrors).toEqual([])
})

test('screenshot editor: redact, text, steps, arrow, undo/redo, crop, paste, pixelate; the download is pixels only', async ({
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
  const file = { name: 'shot.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }
  await page.locator('input[type=file]').setInputFiles(file)
  const canvas = page.getByLabel('Screenshot being edited')
  await expect(canvas).toBeVisible()
  const at = async (x: number, y: number) => {
    await canvas.scrollIntoViewIfNeeded()
    const b = (await canvas.boundingBox())!
    const w = await canvas.evaluate((c: HTMLCanvasElement) => [c.width, c.height])
    return { x: b.x + (x * b.width) / w[0], y: b.y + (y * b.height) / w[1] }
  }
  const dragOn = async (x1: number, y1: number, x2: number, y2: number) => {
    const p1 = await at(x1, y1)
    const p2 = await at(x2, y2)
    await page.mouse.move(p1.x, p1.y)
    await page.mouse.down()
    await page.mouse.move(p2.x, p2.y, { steps: 5 })
    await page.mouse.up()
  }
  const clickOn = async (x: number, y: number) => {
    const p = await at(x, y)
    await page.mouse.click(p.x, p.y)
  }
  const tool = (name: string) => page.getByRole('group', { name: 'Tool' }).getByRole('radio', { name, exact: true }).check({ force: true })
  const colour = (name: string) => page.getByRole('group', { name: 'Colour' }).getByRole('radio', { name, exact: true }).check({ force: true })
  const marks = page.getByText(/^\d+ marks?( · .*)?$/)
  const downloaded = async () => {
    const [download] = await Promise.all([page.waitForEvent('download'), click(page, 'Download PNG')])
    const fs = await import('node:fs/promises')
    const bytes = await fs.readFile((await download.path())!)
    const read = await page.evaluate(async (b64) => {
      const img = new Image()
      img.src = `data:image/png;base64,${b64}`
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = img.height
      const x = c.getContext('2d')!
      x.drawImage(img, 0, 0)
      return { size: [img.width, img.height], data: Array.from(x.getImageData(0, 0, img.width, img.height).data) }
    }, bytes.toString('base64'))
    const px = (x: number, y: number) => read.data.slice((y * read.size[0] + x) * 4, (y * read.size[0] + x) * 4 + 4)
    return { name: download.suggestedFilename(), size: read.size, px }
  }

  // Redact the ID.
  await dragOn(10, 20, 250, 80)
  await expect(marks).toHaveText('1 mark · 1 redacted')

  // A text label in blue.
  await tool('Text')
  await colour('Blue')
  await page.getByLabel('Text to place').fill('Price did not change')
  await clickOn(270, 120)

  // Two numbered steps in red, then an arrow.
  await tool('Steps')
  await colour('Red')
  await clickOn(360, 40)
  await expect(page.getByText('Next marker: 2')).toBeVisible()
  await clickOn(30, 170)
  await expect(page.getByText('Next marker: 3')).toBeVisible()
  await tool('Arrow')
  await dragOn(120, 150, 220, 150)
  await expect(marks).toHaveText('5 marks · 1 redacted')

  // Undo and redo, by button and keyboard.
  await click(page, 'Undo')
  await expect(marks).toHaveText('4 marks · 1 redacted')
  await click(page, 'Redo')
  await expect(marks).toHaveText('5 marks · 1 redacted')
  await page.getByRole('button', { name: 'Undo' }).focus()
  await page.keyboard.press('Control+z')
  await expect(marks).toHaveText('4 marks · 1 redacted')
  await page.keyboard.press('Control+y')
  await expect(marks).toHaveText('5 marks · 1 redacted')

  let out = await downloaded()
  expect(out.name).toBe('shot-edited.png')
  expect(out.size).toEqual([400, 200]) // full resolution, not the on-screen size
  expect(out.px(40, 50)).toEqual([0, 0, 0, 255]) // the red ID is under the black box
  expect(out.px(200, 70)).toEqual([0, 0, 0, 255])
  expect(out.px(268, 118)).toEqual([37, 99, 235, 255]) // blue label background
  expect(out.px(348, 40)).toEqual([220, 38, 38, 255]) // step 1 marker, beside the white digit
  expect(out.px(170, 150).slice(0, 3)).toEqual([220, 38, 38]) // on the arrow
  expect(out.px(350, 190)).toEqual([255, 255, 255, 255]) // untouched

  // Crop by keyboard: keep the left 300 x 100.
  await tool('Crop')
  await page.getByText('Or enter the area in pixels (keyboard)').click()
  await fill(page, 'Left', '0')
  await fill(page, 'Top', '0')
  await fill(page, 'Width', '300')
  await fill(page, 'Height', '100')
  await click(page, 'Add crop area')
  await expect(page.getByText(/after crop 300 × 100 px/)).toBeVisible()
  out = await downloaded()
  expect(out.size).toEqual([300, 100])
  expect(out.px(40, 50)).toEqual([0, 0, 0, 255])

  // Paste a new screenshot (Ctrl+V): it replaces the old one and clears the marks.
  await page.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const dt = new DataTransfer()
    dt.items.add(new File([bytes], 'pasted.png', { type: 'image/png' }))
    document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }))
  }, png)
  await expect(marks).toHaveText('0 marks')
  await expect(page.getByText('Original 400 × 200 px')).toBeVisible()

  // Pixelate the whole image by keyboard: each 50 px block becomes one colour.
  await tool('Pixelate')
  await page.getByText('Or enter the area in pixels (keyboard)').click()
  await fill(page, 'Width', '400')
  await fill(page, 'Height', '200')
  await click(page, 'Add pixelate area')
  out = await downloaded()
  expect(out.name).toBe('pasted-edited.png')
  expect(out.px(20, 50)).toEqual(out.px(45, 95))
  expect(out.px(20, 50)).not.toEqual([255, 0, 0, 255])

  // A file that is not an image is refused and the previous screenshot is no longer shown.
  await page.locator('input[type=file]').setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') })
  await expect(page.getByText('Choose a PNG, JPEG, WebP, GIF or BMP image.')).toBeVisible()
  await expect(canvas).toHaveCount(0)
  expect(consoleErrors).toEqual([])
})

// Each upgraded tool (test design, API, logs, data) with content in it (results, tables, notices), scanned in both themes.
test('character counter: live counts, limit with cut-off, SMS, hidden characters, selection', async ({ page, consoleErrors }) => {
  await open(page, 'count')
  const counts = page.getByLabel('Counts')
  const tile = (name: string) => counts.locator('div', { has: page.getByText(name, { exact: true }) }).locator('dd').first()
  await fill(page, 'Text', 'Peña 😀')
  await expect(tile('Characters')).toHaveText('6')
  await expect(tile('Code points')).toHaveText('6')
  await expect(tile('UTF-16 units')).toHaveText('7')
  await expect(tile('UTF-8 bytes')).toHaveText('10')
  await expect(tile('Words')).toHaveText('1')
  // typing updates at once
  await page.getByLabel('Text', { exact: true }).pressSequentially(' ok')
  await expect(tile('Characters')).toHaveText('9')
  await expect(tile('Words')).toHaveText('2')

  // byte limit: the emoji would be split by a plain cut
  await fill(page, 'Text', 'abc😀')
  await fill(page, 'Limit', '5')
  await page.getByRole('group', { name: 'Count as' }).getByText('UTF-8 bytes', { exact: true }).click() // click the visible label, as a person does
  await expect(page.getByText('7 of 5 bytes ·')).toBeVisible()
  await expect(page.getByText('2 over the limit')).toBeVisible()
  await expect(page.getByLabel('Text with the part over the limit marked').locator('mark')).toHaveText('😀')
  await expect(page.getByText(/A plain cut at 5 bytes would split “😀” \(4 bytes\)/)).toBeVisible()
  await page.getByRole('group', { name: 'Count as' }).getByText('Characters', { exact: true }).click() // click the visible label, as a person does
  await expect(page.getByText('1 left', { exact: true })).toBeVisible()
  await page.getByLabel('Common limits').selectOption({ label: 'VARCHAR2(4000 BYTE) (Oracle)' })
  await expect(page.getByLabel('Limit', { exact: true })).toHaveValue('4000')
  await expect(page.getByRole('radio', { name: 'UTF-8 bytes' })).toBeChecked()

  // SMS: one non-GSM character turns the whole message into UCS-2
  await fill(page, 'Text', 'a'.repeat(161))
  await expect(page.getByText(/GSM-7 · 161 units · 2 messages/)).toBeVisible()
  await fill(page, 'Text', 'Hi 😀')
  await expect(page.getByText(/UCS-2 · 5 UTF-16 units · 1 message/)).toBeVisible()

  // hidden characters: shown, listed in the table, removed on request
  await fill(page, 'Text', 'ID\u200b123\u00a0x')
  await expect(page.getByText(/zero-width space \(U\+200B\) ×1/)).toBeVisible()
  await expect(page.getByLabel('Text with hidden characters shown')).toHaveText('ID⟦U+200B⟧123⟦U+00A0⟧x')
  await expect(page.getByRole('cell', { name: 'hidden: zero-width space' })).toBeVisible()
  await click(page, 'Remove them from the text')
  await expect(page.getByLabel('Text', { exact: true })).toHaveValue('ID123 x')
  await expect(page.getByText('None found.')).toBeVisible()

  // selection counts only the selected part
  const box = page.getByLabel('Text', { exact: true })
  await box.press('Control+Home')
  await box.press('Shift+ArrowRight')
  await box.press('Shift+ArrowRight')
  await expect(page.getByText('Selected: 2 characters · 2 UTF-16 units · 2 bytes')).toBeVisible()
  expect(consoleErrors).toEqual([])
})

const FILLED: [string, (page: Page) => Promise<unknown>][] = [
  ['redact', async (p) => {
    const b64 = await p.evaluate(() => {
      const c = document.createElement('canvas')
      c.width = 300
      c.height = 150
      c.getContext('2d')!.fillRect(0, 0, 10, 10)
      return c.toDataURL('image/png').split(',')[1]
    })
    await p.locator('input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') })
    // Click the visible label: a forced click on the hidden radio itself sometimes misses.
    await p.locator('label').filter({ has: p.getByRole('radio', { name: 'Text', exact: true }) }).click()
    await expect(p.getByRole('radio', { name: 'Text', exact: true })).toBeChecked()
    await p.getByText('Or enter the area in pixels (keyboard)').count()
  }],
  ['boundary', (p) => p.getByRole('radio', { name: 'Text length' }).check({ force: true })],
  ['dates', (p) => fill(p, 'Holidays (YYYY-MM-DD, one per line or separated by commas)', '2026-12-25')],
  ['pairwise', (p) => fill(p, 'Never together (optional)', 'Plan = Bronze & Channel = Mobile')],
  ['edge', (p) => fill(p, 'Text to check', 'A\u200bB')],
  ['synthetic', (p) => p.getByRole('radio', { name: 'SQL INSERT' }).check({ force: true })],
  ['curl', (p) => fill(p, 'cURL command', `curl 'https://test.example/a?x=1' -H 'Authorization: Bearer abc' --data-raw '{"password":"x"}'`)],
  ['json', (p) => fill(p, 'JSON', '{"a": [1, {"b": null}]}').then(() => fill(p, 'Path query', '$..b'))],
  ['json-compare', async (p) => {
    await fill(p, 'Left (e.g. expected)', '{"a":1,"b":[1,2]}')
    await fill(p, 'Right (e.g. actual)', '{"a":"1","c":true}')
    await click(p, 'Compare')
  }],
  ['xml', (p) => p.getByRole('textbox', { name: 'XML', exact: true }).fill('<a><b x="1">t</b></a>').then(() => fill(p, 'XPath', '//b'))],
  ['jwt', (p) => fill(p, 'Token', 'eyJhbGciOiJub25lIn0.eyJzdWIiOiJURVNULTEiLCJleHAiOjE2MDAwMDAwMDB9.')],
  ['timestamp', (p) => fill(p, 'Timestamp or date', '1766131200\n2026-12-19 08:00')],
  ['http', (p) => fill(p, 'Filter', '40')],
  ['encode', (p) => fill(p, 'Text', 'Peña')],
  ['csv', (p) => fill(p, 'CSV text', 'id,name\n1, Ana\n2,\n2,')],
  ['diff', async (p) => {
    await fill(p, 'Before', 'a\nb\nc')
    await fill(p, 'After', 'a\nB\nd')
    await click(p, 'Compare')
  }],
  ['regex', async (p) => {
    await fill(p, 'Pattern', '(\\d+)')
    await fill(p, 'Test text', 'a1 b22')
    await fill(p, 'Replace with (optional)', '#$1')
  }],
  ['hash', (p) => fill(p, 'Text', 'abc').then(() => fill(p, 'Expected checksum (optional)', 'nope'))],
  ['sql', (p) => click(p, 'Run')],
  ['count', (p) => fill(p, 'Text', 'Peña 😀 a\u200b b\r\nc').then(() => fill(p, 'Limit', '5'))],
  ['har', (p) =>
    p.getByLabel('Load HAR file').setInputFiles({
      name: 'r.har',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ log: { entries: [{ time: 1500, request: { method: 'POST', url: 'https://a.test/x', headers: [{ name: 'Cookie', value: 'a' }] }, response: { status: 500, headers: [], content: { mimeType: 'application/json', text: '{}' } } }] } })),
    }).then(() => p.getByRole('button', { name: '/x' }).click())],
  ['log', (p) => p.getByRole('button', { name: 'Show only ERROR' }).click()],
  ['table-compare', (p) => p.getByRole('radio', { name: 'Changed (1)' }).check({ force: true })],
  ['upload', (p) => fill(p, 'Size', '1')],
  ['session', async (p) => {
    await fill(p, 'Mission', 'Explore')
    const n = p.getByRole('textbox', { name: 'Note', exact: true })
    await n.fill('b: x')
    await n.press('Enter')
    await n.fill('q: y')
    await n.press('Enter')
  }],
]

for (const theme of ['light', 'dark'] as const) {
  test(`axe: every upgraded tool with results showing, ${theme} theme (AC12)`, async ({ page, request, consoleErrors }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await request.patch('/api/v1/settings', { data: { theme } })
    const problems: string[] = []
    for (const [key, setUp] of FILLED) {
      await open(page, key)
      if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/dark/)
      await setUp(page)
      await page.waitForTimeout(150) // async results (hashes, SQL) settle
      await page.evaluate(() => window.scrollTo(0, 0))
      await settle(page)
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
      for (const v of r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'))
        problems.push(`${key}: ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
    }
    await request.patch('/api/v1/settings', { data: { theme: 'light' } })
    expect(problems).toEqual([])
    expect(consoleErrors).toEqual([])
  })
}
