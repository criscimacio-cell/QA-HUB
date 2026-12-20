import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeBackend, renderApp } from './helpers'

afterEach(() => vi.unstubAllGlobals())

const item = (over: Record<string, unknown> = {}) => ({
  id: 'k1', title: 'Price rule', body: 'Price by service date', kind: 'business_rule', module: 'Claims',
  pinned: false, source_type: 'note', attachment_id: null, created_at: '2026-12-19T00:00:00Z',
  updated_at: '2026-12-19T00:00:00Z', ...over,
})

const REF = {
  key: 'api-testing', title: 'API testing checklist', summary: 'For one endpoint.', group: 'Checklists',
  reviewed: false, body: '## Happy path\n- [ ] Correct status code\n',
}

describe('Knowledge types, filters and pins', () => {
  it('fills a starting outline for the chosen type and sends type and module', async () => {
    let sent: Record<string, unknown> | null = null
    fakeBackend({
      'GET /api/v1/knowledge': () => [200, { items: [], modules: [] }],
      'GET /api/v1/knowledge/reference': () => [200, { items: [REF] }],
      'POST /api/v1/sensitive/scan': () => [200, { matches: [] }],
      'POST /api/v1/knowledge': (_m, _u, body) => {
        sent = body as Record<string, unknown>
        return [201, item()]
      },
    })
    renderApp('/knowledge')
    const user = userEvent.setup()
    await user.selectOptions(await screen.findByLabelText('Type'), 'business_rule')
    expect((screen.getByLabelText('Text') as HTMLTextAreaElement).value).toMatch(/^## Rule/)
    // Switching type replaces an untouched outline...
    await user.selectOptions(screen.getByLabelText('Type'), 'environment')
    expect((screen.getByLabelText('Text') as HTMLTextAreaElement).value).toMatch(/Do not write passwords/)
    // ...but never text the user changed.
    await user.type(screen.getByLabelText('Text'), 'my edit')
    await user.selectOptions(screen.getByLabelText('Type'), 'how_to')
    expect((screen.getByLabelText('Text') as HTMLTextAreaElement).value).toMatch(/my edit$/)
    await user.type(screen.getByLabelText(/^Title/), 'UAT access')
    await user.type(screen.getByLabelText('Module'), 'Claims')
    await user.click(screen.getByRole('button', { name: 'Save note' }))
    await waitFor(() => expect(sent).not.toBeNull())
    expect(sent!.kind).toBe('how_to')
    expect(sent!.module).toBe('Claims')
    expect(await screen.findByRole('link', { name: 'API testing checklist' })).toHaveAttribute(
      'href',
      '/knowledge/reference/api-testing',
    )
  })

  it('filters the list and pins an item', async () => {
    const urls: string[] = []
    let pinned = false
    const fetchMock = fakeBackend({
      'GET /api/v1/knowledge': () => [200, { items: [item({ pinned })], modules: ['Billing', 'Claims'] }],
      'GET /api/v1/knowledge?kind=known_issue': () => [200, { items: [], modules: ['Billing', 'Claims'] }],
      'GET /api/v1/knowledge/reference': () => [200, { items: [] }],
      'PATCH /api/v1/knowledge/k1': (_m, _u, body) => {
        pinned = (body as { pinned: boolean }).pinned
        return [200, item({ pinned })]
      },
    })
    renderApp('/knowledge')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Pin Price rule' }))
    expect(await screen.findByRole('button', { name: 'Unpin Price rule' })).toBeInTheDocument()
    expect(screen.getByText('Pinned')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Show type'), 'known_issue')
    expect(await screen.findByText('Nothing matches these filters.')).toBeInTheDocument()
    for (const [u] of fetchMock.mock.calls) urls.push(String(u))
    expect(urls.some((u) => u.endsWith('/knowledge?kind=known_issue'))).toBe(true)
  })

  it('shows a checklist as an unreviewed draft and saves an editable copy', async () => {
    let sent: Record<string, unknown> | null = null
    fakeBackend({
      'GET /api/v1/knowledge/reference/api-testing': () => [200, REF],
      'POST /api/v1/knowledge': (_m, _u, body) => {
        sent = body as Record<string, unknown>
        return [201, item({ id: 'k9', title: REF.title, kind: 'checklist', body: REF.body })]
      },
      'GET /api/v1/knowledge/k9': () => [200, item({ id: 'k9', title: REF.title, kind: 'checklist', body: REF.body })],
    })
    const { router } = renderApp('/knowledge/reference/api-testing')
    const user = userEvent.setup()
    expect(await screen.findByRole('heading', { level: 1, name: 'API testing checklist' })).toBeInTheDocument()
    expect(screen.getByText('Draft, not reviewed')).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Correct status code' }))
    expect(screen.getByText(/1 of 1 ticked/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save a copy to my notes' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/knowledge/k9'))
    expect(sent!.kind).toBe('checklist')
    expect(sent!.body).toContain('- [x] Correct status code') // the tick is kept in the copy
  })

  it('edits type and module and shows a formatted view', async () => {
    let sent: Record<string, unknown> | null = null
    fakeBackend({
      'GET /api/v1/knowledge/k1': () => [200, item({ body: '## Rule\n- one' })],
      'PUT /api/v1/knowledge/k1': (_m, _u, body) => {
        sent = body as Record<string, unknown>
        return [200, item({ ...(body as object) })]
      },
    })
    renderApp('/knowledge/k1')
    const user = userEvent.setup()
    await user.selectOptions(await screen.findByLabelText('Type'), 'known_issue')
    await user.click(screen.getByRole('button', { name: 'Formatted view' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Rule' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(sent).not.toBeNull())
    expect(sent).toMatchObject({ kind: 'known_issue', module: 'Claims', pinned: false })
  })
})
