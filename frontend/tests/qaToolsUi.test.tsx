import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeBackend, renderApp } from './helpers'

afterEach(() => vi.unstubAllGlobals())

describe('QA tools in the Toolbox', () => {
  it('groups tools and opens Boundary values first', async () => {
    fakeBackend()
    renderApp('/toolbox')
    expect(await screen.findByRole('heading', { level: 2, name: 'Test design' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Boundary values' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(screen.getByRole('table', { name: 'Boundary values' })).getAllByRole('row')).toHaveLength(8) // header + 7 values for 1-30
  })

  it('hides secrets in the cURL tool and makes no request', async () => {
    const fetchMock = fakeBackend()
    renderApp('/toolbox?tool=curl')
    const user = userEvent.setup()
    await user.click(await screen.findByLabelText('cURL command'))
    await user.paste("curl 'https://x.test/a?token=SECRET1' -H 'Authorization: Bearer SECRET2' --data-raw '{\"password\":\"SECRET3\"}'")
    const out = screen.getByLabelText('Request for the ticket').textContent ?? ''
    expect(out).toContain('POST https://x.test/a')
    expect(out).not.toMatch(/SECRET/)
    await user.click(screen.getByLabelText(/Hide tokens/))
    expect(screen.getByText(/Secrets are shown/)).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('x.test'))).toBe(false)
  })

  it('shows pairwise row count against all combinations', async () => {
    fakeBackend()
    renderApp('/toolbox?tool=pairwise')
    expect(await screen.findByText(/instead of 54 for/)).toBeInTheDocument()
  })

  it('computes age on a date with the 29 February rule explained', async () => {
    fakeBackend()
    renderApp('/toolbox?tool=dates')
    expect(await screen.findByText(/Age on 2026-02-28:/)).toHaveTextContent('17')
    expect(screen.getByText(/29 February birthday is counted as reached on 1 March/)).toBeInTheDocument()
  })
})
