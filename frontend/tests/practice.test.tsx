import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeBackend, renderApp } from './helpers'

const LAB = {
  key: 'login',
  title: 'Login form',
  summary: 's',
  defect_count: 1,
  best_score_pct: null,
  completed: 0,
  lesson_keys: [],
  objective: 'Find defects.',
  contract: ['C1: Lock after 5.'],
  actions: ['login'],
}
const SESSION = {
  id: 's1',
  lab: LAB,
  mode: 'guided',
  seed: 1,
  started_at: '2026-12-19T00:00:00Z',
  finished_at: null,
  view: { test_accounts: [{ username: 'clerk.ana', password: 'pw' }], attempt_log: [] },
  findings: [],
  revealed: false,
  score_pct: null,
  found_defects: null,
  tasks: [{ text: 'Try six wrong passwords.', hint: 'Check C1.' }],
}
const DEFECT = { id: 'L1', title: 'Never locks', severity: 'S1', contract_ref: 'C1', how_to_find: 'Six wrong.', explanation: 'Unlimited guesses.' }

afterEach(() => vi.unstubAllGlobals())

describe('Practice', () => {
  it('lists labs and the automation lab with the runner status', async () => {
    fakeBackend({
      'GET /api/v1/labs': () => [
        200,
        { items: [LAB], runner: { available: false, reason: 'Docker is running as root.', decision: 'Q-10' } },
      ],
    })
    renderApp('/practice')
    expect(await screen.findByRole('link', { name: 'Open the Login form lab' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open the automation lab' })).toBeInTheDocument()
    expect(screen.getByText('Docker is running as root.')).toBeInTheDocument()
  })

  it('automation lab: Run is disabled with setup steps when the runner is not rootless', async () => {
    fakeBackend({
      'GET /api/v1/labs/automation': () => [
        200,
        {
          key: 'automation',
          title: 'Automation lab',
          summary: 's',
          spec: 'R1 quantity 1 to 30',
          starter: 'import unittest',
          runner: { available: false, state: 'not_rootless', reason: 'Docker is running as root.', decision: 'Q-10', setup: ['docker context use rootless'] },
        },
      ],
    })
    renderApp('/practice/automation')
    expect(await screen.findByRole('button', { name: 'Run code' })).toBeDisabled()
    expect(screen.getByText('docker context use rootless')).toBeInTheDocument()
  })

  it('automation lab: runs the code and shows how many defects were caught', async () => {
    localStorage.clear()
    let sent: unknown = null
    fakeBackend({
      'GET /api/v1/labs/automation': () => [
        200,
        {
          key: 'automation',
          title: 'Automation lab',
          summary: 's',
          spec: 'R1',
          starter: 'import unittest',
          runner: { available: true, state: 'available', reason: 'Rootless Docker is ready.', decision: 'Q-10' },
        },
      ],
      'POST /api/v1/labs/automation/run': (_m, _p, body) => {
        sent = body
        return [
          200,
          {
            outcome: 'ok',
            message: 'Your tests catch 1 of 4 planted defects.',
            tests_run: 2,
            caught: 1,
            total: 4,
            variants: [
              { label: 'Variant 1', caught: true },
              { label: 'Variant 2', caught: false },
            ],
            output: '',
            duration_ms: 900,
          },
        ]
      },
    })
    const user = userEvent.setup()
    renderApp('/practice/automation')
    await user.click(await screen.findByRole('button', { name: 'Run code' }))
    expect(await screen.findByText('Your tests catch 1 of 4 planted defects.')).toBeInTheDocument()
    expect(sent).toEqual({ code: 'import unittest' })
    expect(screen.getByText('Caught the defect')).toBeInTheDocument()
  })

  it('sends a login, shows the reply, then reveals and records the result', async () => {
    let acted: unknown = null
    let scored: unknown = null
    let revealed = false
    fakeBackend({
      'GET /api/v1/labs/sessions/s1': () => [200, SESSION],
      'POST /api/v1/labs/sessions/s1/act': (_m, _p, body) => {
        acted = body
        return [200, { result: { ok: false, message: 'No account with this username.' }, session: SESSION }]
      },
      'POST /api/v1/labs/sessions/s1/reveal': () => {
        revealed = true
        return [200, { ...SESSION, revealed: true, defects: [DEFECT] }]
      },
      'POST /api/v1/labs/sessions/s1/score': (_m, _p, body) => {
        scored = body
        return [200, { ...SESSION, revealed: true, defects: [DEFECT], score_pct: 100, found_defects: ['L1'] }]
      },
    })
    renderApp('/practice/session/s1')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Hint 1' }))
    expect(screen.getByText('Hint: Check C1.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Username'), 'nobody')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText(/No account with this username/)).toBeInTheDocument()
    expect(acted).toEqual({ action: 'login', params: { username: 'nobody', password: '', remember_me: false } })
    expect(screen.queryByText('Never locks')).not.toBeInTheDocument() // answers hidden until reveal
    await user.click(screen.getByRole('button', { name: 'Show the answers' }))
    await user.click(screen.getByRole('button', { name: 'Show the planted defects' }))
    await waitFor(() => expect(revealed).toBe(true))
    await user.click(await screen.findByLabelText('L1: Never locks'))
    await user.click(screen.getByRole('button', { name: 'Record my result' }))
    expect(await screen.findByText('You found 100%')).toBeInTheDocument()
    expect(scored).toEqual({ found: ['L1'] })
  })

  it('a finding links to Ticket Studio with the text as rough notes', async () => {
    fakeBackend({
      'GET /api/v1/labs/sessions/s1': () => [200, { ...SESSION, findings: [{ id: 'f1', text: 'Never locks after 6 tries', created_at: '' }] }],
      'GET /api/v1/templates': () => [200, { items: [{ id: 'builtin-defect', name: 'Defect', ticket_type: 'defect', is_builtin: true, updated_at: '', fields: [] }] }],
      'GET /api/v1/tickets': () => [200, { items: [] }],
    })
    renderApp('/practice/session/s1')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('link', { name: 'Write a ticket' }))
    expect(await screen.findByLabelText('Rough notes')).toHaveValue('Never locks after 6 tries')
  })
})
