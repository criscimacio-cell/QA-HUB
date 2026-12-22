import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, settle } from './fixtures'

// "My tools": the user's own tools in their private data folder, shown under a Toolbox dropdown.
// These are synthetic tools written into the test's temporary data folder: the real tools are
// private and never in the repository.

const SERVER_PORT = 8801

const PAGE = `<!doctype html><html lang="en"><head><title>Counter</title></head><body>
<main><h1>Counter tool</h1><p id="n"></p><button id="b">Add one</button></main>
<script>
const show = () => (document.getElementById('n').textContent = 'Count: ' + (localStorage.getItem('n') || '0'))
document.getElementById('b').onclick = () => { localStorage.setItem('n', String(+(localStorage.getItem('n') || 0) + 1)); show() }
show()
</script></body></html>`

const SCRIPT = `import pathlib, sys
src, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
(out / "upper.txt").write_text(src.read_text().upper())
print("lines:", len(src.read_text().splitlines()), "label:", sys.argv[3] if len(sys.argv) > 3 else "-")
`

let folder = ''

test.beforeAll(async ({ request }) => {
  folder = (await (await request.get('/api/v1/my-tools')).json()).folder
  const add = (id: string, manifest: object, files: Record<string, string> = {}) => {
    mkdirSync(join(folder, id), { recursive: true })
    for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, id, name), text)
    writeFileSync(join(folder, id, 'qa-tool.json'), JSON.stringify(manifest))
  }
  add('counter', { name: 'Counter page', kind: 'page', description: 'A page tool.' }, { 'index.html': PAGE })
  add(
    'upper',
    {
      name: 'Upper case',
      kind: 'script',
      command: ['python3', '{tool_dir}/upper.py', '{src}', '{work}/out', { if: 'label', args: ['{label}'] }],
      inputs: [
        { id: 'src', label: 'Text file', type: 'file', accept: '.txt' },
        { id: 'label', label: 'Label', type: 'text', optional: true },
      ],
    },
    { 'upper.py': SCRIPT },
  )
  add(
    'static-server',
    { name: 'Static server', kind: 'server', command: ['python3', '-m', 'http.server', '--bind', '127.0.0.1', '{port}'], port: SERVER_PORT },
    { 'index.html': '<!doctype html><html lang="en"><title>S</title><h1>Served by its own server</h1></html>' },
  )
  add('broken', { name: 'Broken tool', kind: 'script' })
})

test.afterAll(() => {
  if (folder) rmSync(folder, { recursive: true, force: true })
})

test('my tools appear in a dropdown and open unchanged', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/toolbox')
  const select = page.getByLabel('Choose one of your tools')
  await expect(select.locator('option')).toHaveText([
    'Choose one of your 4 tools…',
    'Broken tool (needs attention)',
    'Counter page',
    'Static server',
    'Upper case',
    'How to add your own tools',
  ])

  // Page tool: its own script and storage work inside the frame, and it survives a reload.
  await select.selectOption('my:counter')
  await expect(page).toHaveURL(/tool=my%3Acounter/)
  await expect(page.getByRole('heading', { name: 'Counter page', level: 2 })).toBeVisible()
  const frame = page.frameLocator('iframe[title="Counter page"]')
  await frame.getByRole('button', { name: 'Add one' }).click()
  await frame.getByRole('button', { name: 'Add one' }).click()
  await expect(frame.getByText('Count: 2')).toBeVisible()
  await page.reload()
  await expect(page.frameLocator('iframe').getByText('Count: 2')).toBeVisible()
  await settle(page)
  const results = await new AxeBuilder({ page }).exclude('iframe').analyze()
  expect(results.violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))).toEqual([])

  // Choosing a built-in tool leaves the dropdown on its placeholder.
  await page.getByRole('button', { name: 'JSON format', exact: true }).click()
  await expect(select).toHaveValue('-')
})

test('a script tool runs with a form and offers its output files', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/toolbox?tool=my:upper')
  await page.getByRole('button', { name: 'Run Upper case' }).click()
  await expect(page.getByRole('alert')).toHaveText('Fill in: Text file.')
  await page.getByLabel('Text file').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('one\ntwo\n') })
  await page.getByLabel('Label (optional)').fill('batch 7; echo nope')
  await page.getByRole('button', { name: 'Run Upper case' }).click()
  const result = page.getByRole('region', { name: 'Run result' })
  await expect(result).toContainText('Finished')
  await expect(result).toContainText('Exit code 0')
  // A value with shell characters arrives as one plain argument.
  await expect(page.getByLabel('Program output')).toHaveText('lines: 2 label: batch 7; echo nope')
  const [download] = await Promise.all([page.waitForEvent('download'), result.getByRole('link', { name: 'out/upper.txt' }).click()])
  expect(readFileSync(await download.path(), 'utf8')).toBe('ONE\nTWO\n')
})

test('a server tool is started, shown and stopped', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/toolbox?tool=my:static-server')
  await expect(page.getByText(`Not running. It will use port ${SERVER_PORT}.`)).toBeVisible()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByText(`Running on port ${SERVER_PORT}.`)).toBeVisible({ timeout: 30_000 })
  await expect(page.frameLocator('iframe[title="Static server"]').getByRole('heading', { name: 'Served by its own server' })).toBeVisible()
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(page.getByText(`Not running. It will use port ${SERVER_PORT}.`)).toBeVisible()
})

test('a broken tool says what is wrong, and the help explains the folder', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/toolbox?tool=my:broken')
  await expect(page.getByRole('alert')).toContainText('This tool cannot run yet')
  await expect(page.getByRole('alert')).toContainText('No command given.')
  await page.getByLabel('Choose one of your tools').selectOption('my:')
  await expect(page.getByRole('heading', { name: 'How to add your own tools' })).toBeVisible()
  await expect(page.getByText(folder, { exact: true })).toBeVisible()
})
