import { expect, test } from './fixtures'

test('pages fade in, a slow server shows the loading bar and placeholders, buttons lift on hover', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/tickets')
  await expect(page.getByRole('heading', { level: 1, name: 'Tickets' })).toBeVisible()
  // Slow every request for the ticket page down, so the loading state can be seen.
  await page.route('**/api/v1/tickets/**', async (r) => {
    await new Promise((res) => setTimeout(res, 900))
    await r.continue()
  })
  const id = await page.evaluate(async () => {
    const t = await (await fetch('/api/v1/templates')).json()
    const tpl = (Array.isArray(t) ? t : t.items)[0]
    const body = await (
      await fetch('/api/v1/tickets', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ template_id: tpl.id, body: {} }),
      })
    ).json()
    return body.id
  })
  await page.evaluate((i) => {
    history.pushState({}, '', `/tickets/${i}`)
    dispatchEvent(new PopStateEvent('popstate'))
  }, id)
  await expect(page.getByRole('status').filter({ hasText: 'Loading ticket…' })).toBeVisible()
  await expect(page.locator('.skeleton').first()).toBeVisible()
  await expect(page.getByTestId('top-progress')).toHaveAttribute('data-active', 'true')
  await expect(page.getByRole('heading', { level: 2, name: 'Edit and self-check' })).toBeVisible({ timeout: 5000 })
  await expect(page.getByRole('status').filter({ hasText: 'Loading ticket…' })).toHaveCount(0)
  await expect(page.getByTestId('top-progress')).not.toHaveAttribute('data-active')

  const btn = page.getByRole('button', { name: 'Check my ticket' })
  const before = await btn.boundingBox()
  await btn.hover()
  await page.waitForTimeout(250)
  const after = await btn.boundingBox()
  expect(before!.y - after!.y).toBeCloseTo(1, 0)
})

test('with reduced motion asked for, nothing moves', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/toolbox')
  const durations = await page.evaluate(() =>
    document.getAnimations().map((a) => Number(a.effect?.getComputedTiming().duration ?? 0)),
  )
  expect(durations.every((d) => d < 1)).toBe(true)
  const btn = page.getByRole('button', { name: /Boundary values/ }).first()
  const before = await btn.boundingBox()
  await btn.hover()
  await page.waitForTimeout(50)
  expect((await btn.boundingBox())!.y).toBeCloseTo(before!.y, 0)
})
