import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LEAVE_MESSAGE } from '../src/lib/useUnsavedChanges'
import { fakeBackend, renderApp } from './helpers'

const DEFECT = {
  id: 'builtin-defect',
  name: 'Defect',
  ticket_type: 'defect',
  is_builtin: true,
  updated_at: '2026-12-19T00:00:00Z',
  fields: [{ key: 'title', label: 'Title', required: true, help: '', multiline: false }],
}

const routes = {
  'GET /api/v1/templates': () => [200, { items: [DEFECT] }] as [number, unknown],
  'GET /api/v1/tickets': () => [200, { items: [] }] as [number, unknown],
  'GET /api/v1/test-suites': () => [200, { items: [] }] as [number, unknown],
  'GET /api/v1/knowledge': () => [200, { items: [] }] as [number, unknown],
}

afterEach(() => vi.unstubAllGlobals())

describe('Unsaved changes', () => {
  it('asks before leaving the ticket form with typed notes, and stays if the user cancels', async () => {
    fakeBackend(routes)
    const confirm = vi.fn(() => false)
    vi.stubGlobal('confirm', confirm)
    const { router } = renderApp('/tickets')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Rough notes'), 'price does not change')
    await user.click(screen.getByRole('link', { name: 'Test Cases' }))
    expect(confirm).toHaveBeenCalledWith(LEAVE_MESSAGE)
    expect(router.state.location.pathname).toBe('/tickets')
    expect(screen.getByLabelText('Rough notes')).toHaveValue('price does not change')
  })

  it('leaves when the user agrees to lose the changes', async () => {
    fakeBackend(routes)
    vi.stubGlobal('confirm', vi.fn(() => true))
    const { router } = renderApp('/tickets')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Rough notes'), 'x')
    await user.click(screen.getByRole('link', { name: 'Test Cases' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/test-cases'))
  })

  it('does not ask when nothing was typed', async () => {
    fakeBackend(routes)
    const confirm = vi.fn(() => false)
    vi.stubGlobal('confirm', confirm)
    const { router } = renderApp('/tickets')
    const user = userEvent.setup()
    await screen.findByLabelText('Rough notes')
    await user.click(screen.getByRole('link', { name: 'Test Cases' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/test-cases'))
    expect(confirm).not.toHaveBeenCalled()
  })

  it('does not ask after a successful save navigates to the new ticket', async () => {
    const ticket = {
      id: 't1', template_id: 'builtin-defect', ticket_type: 'defect', title: 'Price wrong', module: null,
      environment: null, status: 'draft', severity_suggested: null,
      created_at: '2026-12-19T00:00:00Z', updated_at: '2026-12-19T00:00:00Z',
      current: { version_no: 1, body: { title: 'Price wrong' }, missing_fields: [], source: 'manual', ai_model: null, created_at: '2026-12-19T00:00:00Z' },
      versions: [{ version_no: 1, source: 'manual', ai_model: null, created_at: '2026-12-19T00:00:00Z' }],
    }
    fakeBackend({
      ...routes,
      'POST /api/v1/sensitive/scan': () => [200, { matches: [] }],
      'POST /api/v1/tickets': () => [201, ticket],
      'GET /api/v1/tickets/t1': () => [200, ticket],
      'GET /api/v1/tickets/t1/render?format=plain&detail=detailed': () => [200, { text: 'Title: Price wrong' }],
      'GET /api/v1/attachments?owner_type=ticket&owner_id=t1': () => [200, { items: [] }],
    })
    const confirm = vi.fn(() => false)
    vi.stubGlobal('confirm', confirm)
    const { router } = renderApp('/tickets')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(/^Title/), 'Price wrong')
    await user.click(screen.getByRole('button', { name: 'Save ticket' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/tickets/t1'))
    expect(confirm).not.toHaveBeenCalled()
  })

  it('asks before leaving a half-written test suite', async () => {
    fakeBackend(routes)
    const confirm = vi.fn(() => false)
    vi.stubGlobal('confirm', confirm)
    const { router } = renderApp('/test-cases')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(/^Suite name/), 'Pricing')
    await user.click(screen.getByRole('link', { name: 'Knowledge' }))
    expect(confirm).toHaveBeenCalled()
    expect(router.state.location.pathname).toBe('/test-cases')
  })

  it('warns when the tab is closed or reloaded with unsaved notes', async () => {
    fakeBackend(routes)
    renderApp('/tickets')
    const user = userEvent.setup()
    const before = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(before)
    expect(before.defaultPrevented).toBe(false)
    await user.type(await screen.findByLabelText('Rough notes'), 'x')
    const after = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(after)
    expect(after.defaultPrevented).toBe(true)
  })
})
