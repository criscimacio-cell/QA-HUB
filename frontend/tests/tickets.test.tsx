import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeBackend, renderApp } from './helpers'

const DEFECT = {
  id: 'builtin-defect',
  name: 'Defect',
  ticket_type: 'defect',
  is_builtin: true,
  updated_at: '2026-12-19T00:00:00Z',
  fields: [
    { key: 'title', label: 'Title', required: true, help: '', multiline: false },
    { key: 'module', label: 'Module', required: true, help: '', multiline: false },
    { key: 'steps_to_reproduce', label: 'Steps to reproduce', required: true, help: '', multiline: true },
    { key: 'expected_result', label: 'Expected result', required: true, help: '', multiline: true },
  ],
}

const AI_DRAFT = {
  body: {
    title: '[Claims] Medicine price not refreshed',
    module: 'Claims',
    steps_to_reproduce: 'Not provided',
    expected_result: 'Proposed: price is recalculated',
  },
  missing_fields: ['steps_to_reproduce'],
  source: 'ai',
  assumptions: ['The price table is per date'],
  questions: ['Which build?'],
  severity_suggested: 'S2',
  notes: ["Removed the AI's steps to reproduce: you did not describe any steps."],
  model: 'qwen3:4b-instruct-2507-q4_K_M',
  prompt_hash: 'abc',
  duration_ms: 1200,
}

const TICKET = {
  id: 't1',
  template_id: 'builtin-defect',
  ticket_type: 'defect',
  title: '[Claims] Medicine price not refreshed',
  module: 'Claims',
  environment: null,
  status: 'draft',
  severity_suggested: 'S2',
  created_at: '2026-12-19T00:00:00Z',
  updated_at: '2026-12-19T00:00:00Z',
  current: {
    version_no: 1,
    body: AI_DRAFT.body,
    missing_fields: ['steps_to_reproduce'],
    source: 'ai',
    ai_model: 'qwen3:4b-instruct-2507-q4_K_M',
    created_at: '2026-12-19T00:00:00Z',
  },
  versions: [{ version_no: 1, source: 'ai', ai_model: 'qwen3', created_at: '2026-12-19T00:00:00Z' }],
}

const base = {
  'GET /api/v1/templates': () => [200, { items: [DEFECT] }] as [number, unknown],
  'GET /api/v1/tickets': () => [200, { items: [] }] as [number, unknown],
  'POST /api/v1/sensitive/scan': () => [200, { matches: [] }] as [number, unknown],
}

afterEach(() => vi.unstubAllGlobals())

describe('Tickets page', () => {
  it('shows the AI draft with removed content, questions and a severity labelled as a suggestion', async () => {
    const fetchMock = fakeBackend({ ...base, 'POST /api/v1/ai/ticket-draft': () => [200, AI_DRAFT] })
    renderApp('/tickets')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Rough notes'), 'price stays the same after date change')
    await user.click(screen.getByRole('button', { name: 'Draft with AI' }))
    expect(await screen.findByText(/AI draft — check every line/)).toBeInTheDocument()
    expect(screen.getByText(/did not describe any steps/)).toBeInTheDocument()
    expect(screen.getByText('Which build?')).toBeInTheDocument()
    expect(screen.getByText(/a suggestion only/)).toBeInTheDocument()
    expect(screen.getByLabelText(/^Title/)).toHaveValue('[Claims] Medicine price not refreshed')
    const sent = JSON.parse(fetchMock.mock.calls.find((c) => String(c[0]).includes('ai/ticket-draft'))![1]!.body as string)
    expect(sent.observation).toBe('price stays the same after date change')
  })

  it('falls back to the template draft when the AI is unavailable', async () => {
    fakeBackend({
      ...base,
      'POST /api/v1/ai/ticket-draft': () => [
        503,
        {
          error: { code: 'ai_unavailable', message: 'Ollama is not running.', details: [] },
          fallback: { ...AI_DRAFT, source: 'template', notes: [], assumptions: [], questions: [], severity_suggested: null },
        },
      ],
    })
    renderApp('/tickets')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Rough notes'), 'x')
    await user.click(screen.getByRole('button', { name: 'Draft with AI' }))
    expect(await screen.findByText(/Ollama is not running. The template draft is shown instead./)).toBeInTheDocument()
    expect(screen.getByText('Template draft')).toBeInTheDocument()
  })

  it('asks for notes before drafting with AI', async () => {
    fakeBackend(base)
    renderApp('/tickets')
    await userEvent.click(await screen.findByRole('button', { name: 'Draft with AI' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Write your rough notes first')
  })

  it('warns about sensitive data before saving and saves only after the user confirms', async () => {
    let calls = 0
    fakeBackend({
      ...base,
      'POST /api/v1/sensitive/scan': () => [
        200,
        { matches: [{ field: 'module', kind: 'email', label: 'Email address', excerpt: 'j***@x.com' }] },
      ],
      'POST /api/v1/tickets': (_m, _p, body) => {
        calls += 1
        expect((body as { acknowledge_sensitive: boolean }).acknowledge_sensitive).toBe(true)
        return [201, TICKET]
      },
      'GET /api/v1/tickets/t1': () => [200, TICKET],
      'GET /api/v1/tickets/t1/render?format=plain&detail=detailed': () => [200, { text: 'Title: x' }],
    })
    renderApp('/tickets')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(/^Module/), 'jane@x.com')
    await user.click(screen.getByRole('button', { name: 'Save ticket' }))
    expect(await screen.findByText('This looks like patient data or a secret')).toBeInTheDocument()
    expect(calls).toBe(0)
    expect(screen.getByText(/j\*\*\*@x.com/)).toBeInTheDocument()
    const saveAnyway = screen.getByRole('button', { name: 'Save anyway' })
    expect(saveAnyway).toBeDisabled()
    await user.click(screen.getByLabelText(/I checked/))
    await user.click(saveAnyway)
    expect(await screen.findByRole('heading', { level: 1, name: TICKET.title })).toBeInTheDocument()
    expect(calls).toBe(1)
  })

  it('still shows the warning when the server refuses the save (409)', async () => {
    let calls = 0
    fakeBackend({
      ...base,
      'POST /api/v1/tickets': (_m, _p, body) => {
        calls += 1
        if (!(body as { acknowledge_sensitive: boolean }).acknowledge_sensitive) {
          return [
            409,
            {
              error: {
                code: 'sensitive_data_detected',
                message: 'looks sensitive',
                details: [{ field: 'module', issue: 'Email address: j***@x.com' }],
              },
            },
          ]
        }
        return [201, TICKET]
      },
      'GET /api/v1/tickets/t1': () => [200, TICKET],
      'GET /api/v1/tickets/t1/render?format=plain&detail=detailed': () => [200, { text: 'Title: x' }],
    })
    renderApp('/tickets')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(/^Module/), 'jane@x.com')
    await user.click(screen.getByRole('button', { name: 'Save ticket' }))
    expect(await screen.findByText('This looks like patient data or a secret')).toBeInTheDocument()
    expect(screen.getByText(/j\*\*\*@x.com/)).toBeInTheDocument()
    const saveAnyway = screen.getByRole('button', { name: 'Save anyway' })
    expect(saveAnyway).toBeDisabled()
    await user.click(screen.getByLabelText(/I checked/))
    await user.click(saveAnyway)
    expect(await screen.findByRole('heading', { level: 1, name: TICKET.title })).toBeInTheDocument()
    expect(calls).toBe(2)
  })

  it('disables AI drafting when AI is off in settings', async () => {
    fakeBackend({
      ...base,
      'GET /api/v1/settings': () => [200, { theme: 'system', ai_enabled: false, ai_model: 'm', ai_timeout_s: 60, schema_version: 2, updated_at: '' }],
    })
    renderApp('/tickets')
    expect(await screen.findByRole('button', { name: 'Draft with AI' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Fill with template' })).toBeEnabled()
  })
})

describe('Ticket detail', () => {
  it('renders in the chosen Jira format and copies it', async () => {
    fakeBackend({
      ...base,
      'GET /api/v1/tickets/t1': () => [200, TICKET],
      'GET /api/v1/tickets/t1/render?format=plain&detail=detailed': () => [200, { text: 'Title: plain' }],
      'GET /api/v1/tickets/t1/render?format=wiki&detail=detailed': () => [200, { text: 'h3. Title' }],
    })
    renderApp('/tickets/t1')
    const user = userEvent.setup()
    // userEvent installs its own clipboard; replace it after setup.
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    expect(await screen.findByText('Title: plain')).toBeInTheDocument()
    expect(screen.getByText(/S2 Major \(not confirmed\)/)).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Format'), 'wiki')
    expect(await screen.findByText('h3. Title')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(writeText).toHaveBeenCalledWith('h3. Title')
    expect(screen.getByText('Copied.')).toBeInTheDocument()
    const pdf = screen.getByRole('link', { name: 'Download PDF' })
    expect(pdf).toHaveAttribute('href', '/api/v1/tickets/t1/export?format=pdf')
  })

  it('shows a clear message for a missing ticket', async () => {
    fakeBackend(base)
    renderApp('/tickets/nope')
    expect(await screen.findByRole('alert')).toHaveTextContent('No route')
  })

  it('restores an old version as a new version', async () => {
    const v2 = {
      ...TICKET,
      current: { ...TICKET.current, version_no: 2, body: { ...TICKET.current.body, module: 'Billing' } },
      versions: [{ version_no: 2, source: 'manual', ai_model: null, created_at: '' }, ...TICKET.versions],
    }
    let posted: unknown = null
    fakeBackend({
      ...base,
      'GET /api/v1/tickets/t1': () => [200, v2],
      'GET /api/v1/tickets/t1/render?format=plain&detail=detailed': () => [200, { text: 'x' }],
      'GET /api/v1/tickets/t1/versions/1': () => [200, TICKET.current],
      'POST /api/v1/tickets/t1/versions': (_m, _p, body) => {
        posted = body
        return [201, { ...v2, current: { ...v2.current, version_no: 3 } }]
      },
    })
    renderApp('/tickets/t1')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'View version 1' }))
    await user.click(await screen.findByRole('button', { name: 'Restore as new version' }))
    await waitFor(() => expect(posted).not.toBeNull())
    expect((posted as { body: Record<string, string> }).body.module).toBe('Claims')
    const history = screen.getByRole('region', { name: 'Version history' })
    expect(within(history).queryByRole('button', { name: 'Restore as new version' })).not.toBeInTheDocument()
  })
})
