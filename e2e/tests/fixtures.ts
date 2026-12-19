import { test as base, expect } from '@playwright/test'

export const SECTIONS = [
  { path: '/', label: 'Dashboard' },
  { path: '/academy', label: 'Academy' },
  { path: '/practice', label: 'Practice' },
  { path: '/tickets', label: 'Tickets' },
  { path: '/test-cases', label: 'Test Cases' },
  { path: '/mentor', label: 'Mentor' },
  { path: '/toolbox', label: 'Toolbox' },
  { path: '/knowledge', label: 'Knowledge' },
  { path: '/progress', label: 'Progress' },
  { path: '/settings', label: 'Settings' },
]

/** Fails the test if the page logs a console error or throws. Resets theme first. */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: async ({ page, request }, use) => {
    await request.patch('/api/v1/settings', { data: { theme: 'light' } })
    const errors: string[] = []
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    page.on('pageerror', (e) => errors.push(e.message))
    await use(errors)
    expect(errors, 'console errors').toEqual([])
  },
})

export { expect }
