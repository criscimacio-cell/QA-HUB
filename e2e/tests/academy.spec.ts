import AxeBuilder from '@axe-core/playwright'
import { expect, test, settle } from './fixtures'

async function axe(page: import('@playwright/test').Page) {
  await settle(page)
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}

const KEY = 'manual.boundary-values'

test('lesson → quiz → mastery shows on Progress (AC06, AC07)', async ({ page, request, consoleErrors }) => {
  void consoleErrors
  await page.goto('/academy')
  await page.getByRole('link', { name: 'Boundary value analysis' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Boundary value analysis' })).toBeVisible()
  await expect(page.getByText('Draft, not reviewed').first()).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Everyday analogy' })).toBeVisible()
  expect(await axe(page)).toEqual([])

  // Answer from the quiz file via the API is not possible (answers are hidden), so pick by text.
  await page.getByLabel('0', { exact: true }).check()
  await page.getByLabel('1', { exact: true }).check()
  await page.getByLabel('30', { exact: true }).check()
  await page.getByLabel('31', { exact: true }).check()
  await page.getByLabel('An off-by-one comparison such as < 30 instead of <= 30').check()
  await page.getByLabel('64 and 65').check()
  await page.getByRole('group', { name: 'Question 4' }).getByLabel('False').check()
  await page.getByRole('button', { name: 'Check my answers' }).click()
  await expect(page.getByText('You scored 100% (4 of 4)')).toBeVisible()
  await expect(page.getByText('Passed. This lesson is now mastered.')).toBeVisible()
  expect(await axe(page)).toEqual([])

  await page.goto('/progress')
  await expect(page.getByText(/1 of 41/)).toBeVisible()
  const row = page.getByRole('row', { name: /Boundary value analysis/ })
  await expect(row.getByText('Mastered')).toBeVisible()
  await expect(row.getByText('100%')).toBeVisible()
  expect(await axe(page)).toEqual([])
  const p = await (await request.get('/api/v1/progress')).json()
  expect(p.lessons_mastered).toBe(1)
})

test('order question can be answered with the keyboard', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/academy/foundations.sdlc-stlc')
  const q1 = page.getByRole('group', { name: /Question 1/ })
  await expect(q1.getByRole('button', { name: /Move ".*" up/ }).first()).toBeVisible()
  await q1.getByRole('button', { name: /Move ".*" down/ }).first().focus()
  await page.keyboard.press('Enter')
  await expect(q1.getByRole('listitem')).toHaveCount(5)
})

test('dictionary search and notes (AC19)', async ({ page, consoleErrors }) => {
  void consoleErrors
  await page.goto('/academy/dictionary')
  await page.getByLabel('Search words').fill('nasira')
  await expect(page.getByText('Regression testing', { exact: true })).toBeVisible()
  await expect(page.getByText('Smoke testing', { exact: true })).toBeHidden()
  expect(await axe(page)).toEqual([])

  await page.goto(`/academy/${KEY}`)
  await page.getByLabel('New note').fill('Remember: 0, 1, 30, 31')
  await page.getByRole('button', { name: 'Save note' }).click()
  await expect(page.getByText('Remember: 0, 1, 30, 31')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Remember: 0, 1, 30, 31')).toBeVisible()
})

test('mentor without AI shows matching lesson parts (AC20)', async ({ page, consoleErrors }) => {
  await page.goto(`/mentor?lesson=${KEY}`)
  await page.getByLabel('Your question').fill('What is an off-by-one mistake at the edges?')
  await page.getByRole('button', { name: 'Ask' }).click()
  await expect(page.getByText('AI not available')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'From the lessons' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Boundary value analysis' }).first()).toBeVisible()
  expect(await axe(page)).toEqual([])
  // The expected 503 from the AI endpoint is logged by the browser; nothing else may be.
  consoleErrors.splice(0, consoleErrors.length, ...consoleErrors.filter((e) => !/status of 503/.test(e)))
})

test('every lesson page renders, shows the draft banner and passes the accessibility scan', async ({
  page,
  request,
  consoleErrors,
}) => {
  void consoleErrors
  test.setTimeout(120_000)
  const tracks = (await (await request.get('/api/v1/academy/tracks')).json()).tracks as {
    title: string
    lessons: { key: string; title: string }[]
  }[]
  const lessons = tracks.flatMap((t) => t.lessons)
  expect(lessons.length).toBe(41)
  await page.goto('/academy')
  for (const t of tracks) await expect(page.getByRole('heading', { name: new RegExp(t.title) }).first()).toBeVisible()
  for (const l of lessons) {
    await page.goto(`/academy/${l.key}`)
    await expect(page.getByRole('heading', { level: 1, name: l.title })).toBeVisible()
    await expect(page.getByText('Draft, not reviewed').first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Check my answers' })).toBeVisible()
    expect(await axe(page), l.key).toEqual([])
  }
})
