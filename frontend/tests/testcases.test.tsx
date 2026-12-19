import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeBackend, renderApp } from './helpers'

const CASE = {
  id: 'c1',
  case_key: 'TC-001',
  requirement_ref: 'R-1',
  module: 'Claims',
  scenario: 'R-1 met: quantity accepted',
  case_type: 'positive',
  priority: 'P2',
  preconditions: '',
  test_data: '',
  steps: [],
  expected_result: 'Accepted',
  clarification: null,
  review_status: 'draft',
  source: 'rules',
}

const SUITE = {
  id: 's1',
  name: 'Claims qty',
  requirement_source: 'The system shall allow quantity between 1 and 30.',
  requirement_ref: null,
  created_at: '2026-12-19T00:00:00Z',
  updated_at: '2026-12-19T00:00:00Z',
  cases: [CASE],
  gaps: [{ id: 'g1', requirement_ref: 'R-1', text: 'R-1: are 1 and 30 themselves allowed (inclusive)?', status: 'open', answer: null }],
}

afterEach(() => vi.unstubAllGlobals())

describe('Test Cases', () => {
  it('checks a requirement and shows statements, unclear words and questions', async () => {
    fakeBackend({
      'GET /api/v1/test-suites': () => [200, { items: [] }],
      'POST /api/v1/requirements/analyze': () => [
        200,
        {
          testable_statements: [{ ref: 'R-1', text: 'Search should be fast.', modal: 'should', ambiguous: ['fast'] }],
          other_sentences: [],
          ambiguous_terms: [{ term: 'fast', requirement_ref: 'R-1', sentence: 'Search should be fast.' }],
          gaps: [{ requirement_ref: 'R-1', text: "R-1: 'fast' is not measurable. What exact value or rule is meant?" }],
        },
      ],
    })
    renderApp('/test-cases')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Check requirement' }))
    expect(screen.getByText('Paste the requirement text first.')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/^Requirement text/), 'Search should be fast.')
    await user.click(screen.getByRole('button', { name: 'Check requirement' }))
    expect(await screen.findByText('unclear: fast')).toBeInTheDocument()
    expect(screen.getByText(/is not measurable/)).toBeInTheDocument()
  })

  it('creates a suite and opens it', async () => {
    fakeBackend({
      'GET /api/v1/test-suites': () => [200, { items: [] }],
      'POST /api/v1/test-suites': () => [201, SUITE],
      'GET /api/v1/test-suites/s1': () => [200, SUITE],
    })
    renderApp('/test-cases')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(/^Suite name/), 'Claims qty')
    await user.type(screen.getByLabelText(/^Requirement text/), SUITE.requirement_source)
    await user.click(screen.getByRole('button', { name: 'Create suite with draft cases' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Claims qty' })).toBeInTheDocument()
    expect(screen.getByText(/1 cases, 0 reviewed/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download Excel' })).toHaveAttribute(
      'href',
      '/api/v1/test-suites/s1/export?format=xlsx',
    )
  })

  it('edits a case and marks it reviewed', async () => {
    let patch: Record<string, unknown> | null = null
    fakeBackend({
      'GET /api/v1/test-suites/s1': () => [200, SUITE],
      'PATCH /api/v1/test-suites/s1/cases/c1': (_m, _p, body) => {
        patch = body as Record<string, unknown>
        return [200, { ...SUITE, cases: [{ ...CASE, ...(body as object) }] }]
      },
    })
    renderApp('/test-cases/s1')
    const user = userEvent.setup()
    await user.click(await screen.findByText(/R-1 met: quantity accepted/))
    await user.selectOptions(screen.getByLabelText('Review'), 'reviewed')
    await user.click(screen.getByRole('button', { name: 'Add step' }))
    await user.type(screen.getByLabelText('Step 1 action'), 'Enter 15')
    await user.click(screen.getByRole('button', { name: 'Save TC-001' }))
    await waitFor(() => expect(patch).not.toBeNull())
    expect(patch!.review_status).toBe('reviewed')
    expect(patch!.steps).toEqual([{ action: 'Enter 15', expected: '' }])
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
  })

  it('answers an open question', async () => {
    let sent: unknown = null
    fakeBackend({
      'GET /api/v1/test-suites/s1': () => [200, SUITE],
      'PATCH /api/v1/test-suites/s1/gaps/g1': (_m, _p, body) => {
        sent = body
        return [200, { ...SUITE, gaps: [{ ...SUITE.gaps[0], status: 'answered', answer: 'Yes, inclusive' }] }]
      },
    })
    renderApp('/test-cases/s1')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Answer'), 'Yes, inclusive')
    await user.click(screen.getByRole('button', { name: 'Save answer' }))
    await waitFor(() => expect(sent).toEqual({ status: 'answered', answer: 'Yes, inclusive' }))
    expect(await screen.findByText('0 of 1 still open. Ask the product owner or analyst; record the answer here.')).toBeInTheDocument()
  })

  it('reports AI cases added and skipped, and keeps cases on AI errors', async () => {
    let fail = false
    fakeBackend({
      'GET /api/v1/test-suites/s1': () => [200, SUITE],
      'POST /api/v1/test-suites/s1/ai-cases': () =>
        fail
          ? [503, { error: { code: 'ai_unavailable', message: 'Ollama is not running.', details: [] } }]
          : [200, { ...SUITE, ai: { added: 2, skipped: 1, model: 'qwen3' } }],
    })
    renderApp('/test-cases/s1')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Add AI-drafted cases' }))
    expect(await screen.findByText(/added 2 cases; skipped 1/)).toBeInTheDocument()
    fail = true
    await user.click(screen.getByRole('button', { name: 'Add AI-drafted cases' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Ollama is not running. Your cases are unchanged.')
    expect(screen.getByText(/R-1 met: quantity accepted/)).toBeInTheDocument()
  })
})
