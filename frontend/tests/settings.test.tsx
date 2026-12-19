import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeBackend, renderApp } from './helpers'

afterEach(() => vi.unstubAllGlobals())

const BACKUP = { name: 'qa-companion-backup-20261219-101500.zip', size_bytes: 4096, created_at: '2026-12-19T10:15:00Z' }

describe('settings page', () => {
  it('saves the theme immediately and applies it', async () => {
    const fetchMock = fakeBackend()
    renderApp('/settings')
    await userEvent.click(await screen.findByRole('radio', { name: 'Dark' }))
    await screen.findByText('Theme saved.')
    expect(document.documentElement).toHaveClass('dark')
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')
    expect(JSON.parse(patch![1]!.body as string)).toEqual({ theme: 'dark' })
  })

  it('validates AI fields before sending', async () => {
    const fetchMock = fakeBackend()
    renderApp('/settings')
    const timeout = await screen.findByLabelText('AI timeout (seconds)')
    await userEvent.clear(timeout)
    await userEvent.type(timeout, '999')
    const model = screen.getByLabelText('Model name')
    await userEvent.clear(model)
    await userEvent.type(model, 'bad name!')
    await userEvent.click(screen.getByRole('button', { name: 'Save AI settings' }))
    expect(await screen.findByText('Enter a whole number from 5 to 300.')).toBeInTheDocument()
    expect(timeout).toHaveAttribute('aria-invalid', 'true')
    expect(model).toHaveAttribute('aria-invalid', 'true')
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false)
  })

  it('shows server-side field errors next to the field', async () => {
    fakeBackend({
      'PATCH /api/v1/settings': () => [
        422,
        { error: { code: 'validation_error', message: 'The request is not valid.', details: [{ field: 'ai_model', issue: 'server says no' }] } },
      ],
    })
    renderApp('/settings')
    await userEvent.click(await screen.findByRole('button', { name: 'Save AI settings' }))
    expect(await screen.findByText('server says no')).toBeInTheDocument()
  })

  it('saves valid AI settings', async () => {
    const fetchMock = fakeBackend()
    renderApp('/settings')
    await userEvent.click(await screen.findByRole('checkbox', { name: /Use local AI/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Save AI settings' }))
    expect(await screen.findByText('AI settings saved.')).toBeInTheDocument()
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')
    expect(JSON.parse(patch![1]!.body as string)).toMatchObject({ ai_enabled: false, ai_timeout_s: 60 })
  })

  it('shows a retry when settings cannot load', async () => {
    fakeBackend({ 'GET /api/v1/settings': () => [500, { error: { code: 'internal_error', message: 'Boom', details: [] } }] })
    renderApp('/settings')
    expect(await screen.findByText(/Settings could not be loaded: Boom/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('creates a backup and lists it', async () => {
    let items: unknown[] = []
    fakeBackend({
      'GET /api/v1/backups': () => [200, { items }],
      'POST /api/v1/backups': () => {
        items = [BACKUP]
        return [201, BACKUP]
      },
    })
    renderApp('/settings')
    expect(await screen.findByText('No backups yet.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Create backup now' }))
    expect(await screen.findByText(`Backup created: ${BACKUP.name}`)).toBeInTheDocument()
    const row = (await screen.findByText(BACKUP.name)).closest('tr')!
    expect(within(row).getByText('4.0 KB')).toBeInTheDocument()
    expect(within(row).getByRole('link', { name: `Download ${BACKUP.name}` })).toHaveAttribute(
      'href',
      `/api/v1/backups/${BACKUP.name}/download`,
    )
  })

  it('reports a failed backup', async () => {
    fakeBackend({
      'POST /api/v1/backups': () => [500, { error: { code: 'backup_failed', message: 'integrity check failed', details: [] } }],
    })
    renderApp('/settings')
    await userEvent.click(await screen.findByRole('button', { name: 'Create backup now' }))
    expect(await screen.findByText('Backup failed: integrity check failed')).toBeInTheDocument()
  })

  it('shows verify results, including failed checks', async () => {
    fakeBackend({
      'GET /api/v1/backups': () => [200, { items: [BACKUP] }],
      'POST /api/v1/backups/verify': () => [
        200,
        { name: BACKUP.name, valid: false, manifest: null, checks: [{ name: 'file:qa_companion.db', ok: false, detail: 'hash mismatch' }] },
      ],
    })
    renderApp('/settings')
    await userEvent.click(await screen.findByRole('button', { name: `Check ${BACKUP.name}` }))
    await waitFor(() => expect(screen.getByText('file:qa_companion.db: hash mismatch')).toBeInTheDocument())
  })
})

describe('theme choice', () => {
  it('shows the choice at once and undoes it if saving fails', async () => {
    let release: (v: [number, unknown]) => void = () => {}
    fakeBackend()
    const original = globalThis.fetch as unknown as (u: string, i?: RequestInit) => Promise<Response>
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        const [status, body] = await new Promise<[number, unknown]>((r) => (release = r))
        return new Response(JSON.stringify(body), { status })
      }
      return original(url, init)
    })
    renderApp('/settings')
    const dark = await screen.findByRole('radio', { name: 'Dark' })
    await userEvent.click(dark)
    expect(dark).toBeChecked()
    release([500, { error: { code: 'internal_error', message: 'Disk full', details: [] } }])
    expect(await screen.findByText('Theme not saved: Disk full')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Same as my computer' })).toBeChecked()
  })
})
