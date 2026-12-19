import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeBackend, HEALTH_OK, renderApp } from './helpers'

afterEach(() => vi.unstubAllGlobals())

function health(aiStatus: string, message = 'msg') {
  return { ...HEALTH_OK, ai: { status: aiStatus, model: 'qwen3:4b-instruct-2507-q4_K_M', message } }
}

describe('dashboard', () => {
  it.each([
    ['available', 'Ready'],
    ['model_missing', 'Model not installed'],
    ['unavailable', 'Not reachable'],
    ['disabled', 'Turned off'],
  ])('shows AI status %s in words', async (status, label) => {
    fakeBackend({ 'GET /api/v1/health': () => [200, health(status, 'Run: ollama pull x')] })
    renderApp('/')
    expect(await screen.findByText(label)).toBeInTheDocument()
    expect(screen.getByText('Run: ollama pull x')).toBeInTheDocument()
    expect(screen.getByText('OK')).toBeInTheDocument()
  })

  it('shows database error from a 503 health answer', async () => {
    fakeBackend({
      'GET /api/v1/health': () => [503, { status: 'error', app_version: '0.1.0', db: { status: 'error', schema_version: null }, ai: null }],
    })
    renderApp('/')
    expect(await screen.findByText('Error')).toBeInTheDocument()
  })

  it('explains when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    renderApp('/')
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the QA Companion server')
  })

  it('checks again on request', async () => {
    const fetchMock = fakeBackend()
    renderApp('/')
    await screen.findByText('Ready')
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([u]) => u === '/api/v1/health').length).toBeGreaterThanOrEqual(2),
    )
  })

  it('shows "No backups yet" when there are none', async () => {
    fakeBackend()
    renderApp('/')
    expect(await screen.findByText('No backups yet.')).toBeInTheDocument()
  })
})
