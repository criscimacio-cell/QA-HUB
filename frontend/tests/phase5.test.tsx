import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeBackend, renderApp } from './helpers'

afterEach(() => vi.unstubAllGlobals())

describe('Toolbox', () => {
  it('formats JSON locally without calling the server', async () => {
    const fetchMock = fakeBackend()
    const user = userEvent.setup()
    renderApp('/toolbox?tool=json')
    await user.click(await screen.findByLabelText('JSON'))
    await user.paste('{"a":1}')
    // Formats as you type; no button needed.
    expect((await screen.findByLabelText('Result')).textContent).toBe('{\n  "a": 1\n}')
    expect(screen.getByText('Valid JSON.')).toBeTruthy()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/tools'))).toBe(false)
  })

  it('shows the JWT signature warning and opens a tool from the URL', async () => {
    fakeBackend()
    renderApp('/toolbox?tool=jwt')
    expect(await screen.findByText(/signature is NOT verified/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'JWT decode', pressed: true })).toBeTruthy()
  })

  it('runs SQL on the server playground and shows errors', async () => {
    fakeBackend({
      'GET /api/v1/tools/sql/schema': () => [200, { tables: [{ name: 'claims', columns: [{ name: 'id', type: 'INTEGER' }] }], note: 'Synthetic.' }],
      'POST /api/v1/tools/sql': (_m, _p, body) =>
        (body as { sql: string }).sql.includes('ATTACH')
          ? [422, { error: { code: 'sql_error', message: 'Not allowed in the playground', details: [] } }]
          : [200, { columns: ['id'], rows: [[101], [102]], truncated: false, changes: 0 }],
    })
    const user = userEvent.setup()
    renderApp('/toolbox?tool=sql')
    await user.click(await screen.findByRole('button', { name: 'Run' }))
    expect(await screen.findByText(/^2 rows · \d+ ms$/)).toBeTruthy()
    const box = screen.getByLabelText('SQL')
    await user.clear(box)
    await user.type(box, 'ATTACH x')
    await user.click(screen.getByRole('button', { name: 'Run' }))
    expect(await screen.findByText(/Not allowed/)).toBeTruthy()
  })
})

describe('Knowledge', () => {
  it('falls back to sources when the AI is down', async () => {
    fakeBackend({
      'GET /api/v1/knowledge': () => [200, { items: [], modules: [] }],
      'GET /api/v1/knowledge/reference': () => [200, { items: [] }],
      'POST /api/v1/knowledge/ask': () => [
        503,
        {
          error: { code: 'ai_unavailable', message: 'The local AI is not running.', details: [] },
          fallback: { source: 'search', answer: null, sources: [{ label: 'K1', id: 'k1', title: 'Pricing rules', snippet: 'by [service] date' }] },
        },
      ],
    })
    const user = userEvent.setup()
    renderApp('/knowledge')
    await user.type(await screen.findByLabelText('Question'), 'price')
    await user.click(screen.getByRole('button', { name: 'Ask' }))
    expect(await screen.findByText(/Showing matching sources instead/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Pricing rules' }).getAttribute('href')).toBe('/knowledge/k1')
  })

  it('labels AI answers and reports invented citations', async () => {
    fakeBackend({
      'GET /api/v1/knowledge': () => [200, { items: [], modules: [] }],
      'GET /api/v1/knowledge/reference': () => [200, { items: [] }],
      'POST /api/v1/knowledge/ask': () => [
        200,
        {
          source: 'ai',
          answer: 'Price follows the service date.',
          unsure: false,
          citations: ['K1'],
          dropped_citations: ['K9'],
          sources: [{ label: 'K1', id: 'k1', title: 'Pricing rules', snippet: 's' }],
          message: 'AI answer from your sources only — not reviewed.',
        },
      ],
    })
    const user = userEvent.setup()
    renderApp('/knowledge')
    await user.type(await screen.findByLabelText('Question'), 'price')
    await user.click(screen.getByRole('button', { name: 'Ask' }))
    expect(await screen.findByText(/AI answer — not reviewed/)).toBeTruthy()
    expect(screen.getByText(/Removed sources the AI made up: K9/)).toBeTruthy()
  })

  it('warns before saving a note that looks sensitive', async () => {
    const confirm = vi.fn(() => false)
    vi.stubGlobal('confirm', confirm)
    const fetchMock = fakeBackend({
      'GET /api/v1/knowledge': () => [200, { items: [], modules: [] }],
      'GET /api/v1/knowledge/reference': () => [200, { items: [] }],
      'POST /api/v1/sensitive/scan': () => [200, { matches: [{ kind: 'secret', label: 'a password', masked: 'pa***', field: 'body' }] }],
    })
    const user = userEvent.setup()
    renderApp('/knowledge')
    await user.type(await screen.findByLabelText(/^Title/), 'Login')
    await user.type(screen.getByLabelText('Text'), 'password=abc12345')
    await user.click(screen.getByRole('button', { name: 'Save note' }))
    await waitFor(() => expect(confirm).toHaveBeenCalled())
    expect(fetchMock.mock.calls.some(([url, init]) => url === '/api/v1/knowledge' && init?.method === 'POST')).toBe(false)
  })
})

describe('Global search', () => {
  it('searches from the header and links to results', async () => {
    fakeBackend({
      'GET /api/v1/search?q=price': () => [
        200,
        { query: 'price', results: [{ kind: 'ticket', title: 'Price not refreshed', detail: 'Claims', url: '/tickets/t1' }] },
      ],
    })
    const user = userEvent.setup()
    renderApp('/')
    await user.type(screen.getByRole('searchbox', { name: 'Search everything' }), 'price{Enter}')
    expect(await screen.findByText('1 result for “price”')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Price not refreshed' }).getAttribute('href')).toBe('/tickets/t1')
  })
})

describe('Restore', () => {
  it('asks for confirmation and does nothing when cancelled', async () => {
    const confirm = vi.fn(() => false)
    vi.stubGlobal('confirm', confirm)
    const fetchMock = fakeBackend({
      'GET /api/v1/backups': () => [200, { items: [{ name: 'qa-companion-backup-20261219-000000.zip', size_bytes: 10, created_at: '2026-12-19T00:00:00Z' }] }],
    })
    const user = userEvent.setup()
    renderApp('/settings')
    await user.click(await screen.findByRole('button', { name: 'Restore qa-companion-backup-20261219-000000.zip' }))
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('replaces ALL current'))
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/v1/backups/restore')).toBe(false)
  })
})
