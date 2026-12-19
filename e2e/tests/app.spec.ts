import { expect, SECTIONS, test } from './fixtures'

test('every section opens from the sidebar with no console errors (AC01)', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  const nav = page.getByRole('navigation', { name: 'Main' })
  for (const s of SECTIONS) {
    await nav.getByRole('link', { name: new RegExp(`^${s.label}`) }).click()
    await expect(page).toHaveURL(s.path)
    await expect(page.getByRole('heading', { level: 1, name: s.label })).toBeVisible()
    await expect(page).toHaveTitle(`${s.label} · QA Companion`)
  }
})

test('direct links and reloads work on every section', async ({ page, consoleErrors }) => {
  void consoleErrors
  for (const s of SECTIONS) {
    const response = await page.goto(s.path)
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: s.label })).toBeVisible()
  }
})

test('dashboard shows database OK and AI not reachable in this test setup', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/')
  await expect(page.getByText('OK', { exact: true })).toBeVisible()
  await expect(page.getByText('Not reachable', { exact: true })).toBeVisible()
  await expect(page.getByText(/ollama serve/)).toBeVisible()
})

test('dark theme is saved and survives a reload (AC02)', async ({ page, request, consoleErrors }) => {
  void consoleErrors
  await page.goto('/settings')
  await page.getByRole('radio', { name: 'Dark' }).check()
  await expect(page.getByText('Theme saved.')).toBeVisible()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
  const settings = await (await request.get('/api/v1/settings')).json()
  expect(settings.theme).toBe('dark')
})

test('dark theme applies before first paint, with no light flash', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/settings')
  await page.getByRole('radio', { name: 'Dark' }).check()
  await expect(page.getByText('Theme saved.')).toBeVisible()
  // Block the app bundle: only theme-init.js runs, so the class must come from it.
  await page.route('**/assets/*.js', (route) => route.abort())
  page.removeAllListeners('console')
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
})

test('AI settings are validated and saved (AC02)', async ({ page, request, consoleErrors }) => {
  void consoleErrors
  await page.goto('/settings')
  const timeout = page.getByLabel('AI timeout (seconds)')
  await timeout.fill('999')
  await page.getByRole('button', { name: 'Save AI settings' }).click()
  await expect(page.getByText('Enter a whole number from 5 to 300.')).toBeVisible()
  await timeout.fill('90')
  await page.getByRole('button', { name: 'Save AI settings' }).click()
  await expect(page.getByText('AI settings saved.')).toBeVisible()
  expect((await (await request.get('/api/v1/settings')).json()).ai_timeout_s).toBe(90)
})

test('a backup can be created, listed, checked and downloaded (AC11)', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Create backup now' }).click()
  const created = page.getByText(/^Backup created: qa-companion-backup-/)
  await expect(created).toBeVisible()
  const name = (await created.textContent())!.replace('Backup created: ', '')
  await page.getByRole('button', { name: `Check ${name}` }).click()
  await expect(page.getByRole('row', { name: new RegExp(name) }).getByText('Valid')).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: `Download ${name}` }).click()
  expect((await download).suggestedFilename()).toBe(name)
})

test('a page on another origin cannot call the API (AC25)', async ({ page, request }) => {
  const r = await request.get('/api/v1/settings', { headers: { origin: 'https://evil.example' } })
  expect(r.status()).toBe(403)
  await page.goto('about:blank')
  const status = await page.evaluate(async () => {
    try {
      const res = await fetch('http://127.0.0.1:8799/api/v1/settings')
      return res.status
    } catch {
      return 'blocked'
    }
  })
  expect(status).toBe('blocked')
})
