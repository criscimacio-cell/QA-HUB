import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { vi } from 'vitest'
import App from '../src/App'

export const DEFAULT_SETTINGS = {
  theme: 'system',
  accent: 'crimson',
  ai_enabled: true,
  ai_model: 'qwen3:4b-instruct-2507-q4_K_M',
  ai_timeout_s: 60,
  schema_version: 1,
  updated_at: '2026-12-19T00:00:00Z',
}

export const HEALTH_OK = {
  status: 'ok',
  app_version: '0.1.0',
  db: { status: 'ok', schema_version: 1 },
  ai: { status: 'available', model: DEFAULT_SETTINGS.ai_model, message: 'Local AI is ready.' },
}

type Handler = (method: string, path: string, body: unknown) => [number, unknown]

/** Fake backend: routes by method + path. Unknown routes answer 404. */
export function fakeBackend(overrides: Record<string, Handler> = {}) {
  let settings = { ...DEFAULT_SETTINGS }
  const routes: Record<string, Handler> = {
    'GET /api/v1/settings': () => [200, settings],
    'PATCH /api/v1/settings': (_m, _p, body) => {
      settings = { ...settings, ...(body as object) }
      return [200, settings]
    },
    'GET /api/v1/health': () => [200, HEALTH_OK],
    'GET /api/v1/backups': () => [200, { items: [] }],
    ...overrides,
  }
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const body = init?.body ? JSON.parse(init.body as string) : undefined
    const handler = routes[`${method} ${url}`]
    const [status, data] = handler
      ? handler(method, url, body)
      : [404, { error: { code: 'not_found', message: 'No route', details: [] } }]
    return new Response(JSON.stringify(data), { status })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export function renderApp(path = '/') {
  const router = createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: [path] })
  return { ...render(<RouterProvider router={router} />), router }
}
