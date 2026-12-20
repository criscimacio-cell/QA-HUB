import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { dueText, formatDay } from '../src/lib/format'
import TicketCheckPanel from '../src/pages/tickets/TicketCheckPanel'
import { fakeBackend, renderApp } from './helpers'

afterEach(() => vi.unstubAllGlobals())

const FIELDS = [
  { key: 'title', label: 'Title', required: true, help: '', multiline: false },
  { key: 'actual_result', label: 'Actual Result', required: true, help: '', multiline: true },
]

const RESULT = {
  checks: [
    {
      id: 'actual_vague',
      level: 'fix',
      message: 'Describe exactly what you saw.',
      field: 'actual_result',
      lesson_key: 'web.devtools-console-network',
      lesson_title: 'Browser DevTools for testers: Console and Network',
    },
    {
      id: 'evidence',
      level: 'tip',
      message: 'Add a screenshot.',
      field: null,
      lesson_key: 'security.privacy-test-data',
      lesson_title: 'Privacy and safe test data',
    },
    {
      id: 'sensitive',
      level: 'good',
      message: 'No personal data or secrets were detected.',
      field: null,
      lesson_key: null,
      lesson_title: null,
    },
  ],
  counts: { fix: 1, tip: 1, good: 1 },
  note: 'Rule-based.',
}

describe('format helpers', () => {
  it('formats calendar days and due text', () => {
    expect(formatDay('2026-03-04')).toMatch(/2026/)
    expect(formatDay('not a day')).toBe('not a day')
    expect(dueText(0)).toBe('due today')
    expect(dueText(1)).toBe('1 day overdue')
    expect(dueText(3)).toBe('3 days overdue')
    expect(dueText(-2)).toBe('in 2 days')
  })
})

describe('ticket self-check panel', () => {
  it('shows fixes and tips with field names and lesson links, keeps good ones folded, flags stale results', async () => {
    let sent: unknown
    fakeBackend({
      'POST /api/v1/tickets/check': (_m, _p, body) => {
        sent = body
        return [200, RESULT]
      },
    })
    const { rerender } = render(
      <MemoryRouter>
        <TicketCheckPanel templateId="builtin-defect" body={{ actual_result: 'error' }} fields={FIELDS} confirmed={[]} />
      </MemoryRouter>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Check my ticket' }))
    expect(await screen.findByText('1 to fix · 1 tip · 1 done well')).toBeInTheDocument()
    expect(sent).toEqual({ template_id: 'builtin-defect', body: { actual_result: 'error' }, confirmed_fields: [] })
    expect(screen.getByText('Actual Result:')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Lesson: Browser DevTools/ })).toHaveAttribute(
      'href',
      '/academy/web.devtools-console-network',
    )
    expect(screen.getByText('Done well (1)')).toBeInTheDocument()
    expect(screen.queryByText(/edited since this check/)).not.toBeInTheDocument()

    rerender(
      <MemoryRouter>
        <TicketCheckPanel
          templateId="builtin-defect"
          body={{ actual_result: 'Error 500 shown' }}
          fields={FIELDS}
          confirmed={[]}
        />
      </MemoryRouter>,
    )
    expect(screen.getByText(/edited since this check/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Check again' })).toBeInTheDocument()
  })
})

describe('spaced review', () => {
  it('dashboard lists reviews that are due, linking to the quiz', async () => {
    fakeBackend({
      'GET /api/v1/tickets': () => [200, { items: [] }],
      'GET /api/v1/reviews': () => [
        200,
        {
          rule: 'r',
          scheduled_total: 2,
          due: [
            {
              lesson_key: 'manual.boundary-values',
              title: 'Boundary value analysis',
              track: 'manual',
              minutes: 20,
              stage: 1,
              due_on: '2026-03-04',
              days_overdue: 2,
              last_result: 'passed',
            },
          ],
          upcoming: [],
        },
      ],
    })
    renderApp('/')
    const link = await screen.findByRole('link', { name: 'Boundary value analysis' })
    expect(link).toHaveAttribute('href', '/academy/manual.boundary-values#quiz')
    expect(screen.getByText('2 days overdue')).toBeInTheDocument()
  })

  it('dashboard explains the schedule before anything is mastered', async () => {
    fakeBackend({
      'GET /api/v1/tickets': () => [200, { items: [] }],
      'GET /api/v1/reviews': () => [200, { rule: 'r', scheduled_total: 0, due: [], upcoming: [] }],
    })
    renderApp('/')
    expect(await screen.findByText(/When you master a lesson, it comes back here/)).toBeInTheDocument()
  })

  it('a quiz attempt that counts as a review says when the next one is', async () => {
    const key = 'manual.boundary-values'
    const lesson = {
      key,
      title: 'Boundary value analysis',
      level: 'beginner',
      minutes: 20,
      reviewed: false,
      prerequisites: [],
      mastered: true,
      best_score_pct: 100,
      attempts: 1,
      last_attempt_at: '2026-03-01T00:00:00Z',
      review_due_on: '2026-03-04',
      review_due: true,
      track: 'manual',
      reviewed_by: null,
      reviewed_on: null,
      body: '## In plain words\n\nEdges.',
      prerequisite_titles: [],
      terms: [],
      has_quiz: true,
      previous: null,
      next: null,
    }
    fakeBackend({
      [`GET /api/v1/academy/lessons/${key}`]: () => [200, lesson],
      [`GET /api/v1/notes?lesson_key=${key}`]: () => [200, { items: [] }],
      [`GET /api/v1/academy/lessons/${key}/quiz`]: () => [
        200,
        {
          lesson: key,
          pass_pct: 80,
          version: 'v',
          questions: [{ id: 'q1', type: 'true_false', prompt: 'Edges matter.', hint: 'h' }],
        },
      ],
      [`POST /api/v1/academy/lessons/${key}/attempts`]: () => [
        201,
        {
          score_pct: 100,
          passed: true,
          pass_pct: 80,
          correct: 1,
          total: 1,
          mastered: true,
          review: { counted: true, scheduled: false, result: 'passed', stage: 1, next_due_on: '2026-03-16' },
          results: [{ id: 'q1', correct: true, your_answer: [true], correct_answer: [true], explanation: 'Yes.' }],
        },
      ],
    })
    renderApp(`/academy/${key}`)
    expect(await screen.findByText('Review due')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to the quiz' })).toHaveAttribute('href', '#quiz')
    await userEvent.click(await screen.findByLabelText('True'))
    await userEvent.click(screen.getByRole('button', { name: 'Check my answers' }))
    await waitFor(() => expect(screen.getByText(/Review done\. Next review:/)).toBeInTheDocument())
  })
})
