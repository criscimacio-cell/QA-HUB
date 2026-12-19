import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from '../src/lib/api'

function mockFetch(status: number, body: unknown) {
  return vi.fn().mockResolvedValue(
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }),
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('api client', () => {
  it('returns parsed JSON on success', async () => {
    vi.stubGlobal('fetch', mockFetch(200, { theme: 'dark' }))
    await expect(api.getSettings()).resolves.toEqual({ theme: 'dark' })
  })

  it('turns the backend error format into ApiError with details', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch(422, {
        error: { code: 'validation_error', message: 'The request is not valid.', details: [{ field: 'ai_timeout_s', issue: 'too big' }] },
      }),
    )
    const err = await api.patchSettings({ ai_timeout_s: 999 }).catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.code).toBe('validation_error')
    expect(err.details[0].field).toBe('ai_timeout_s')
  })

  it('reports a network failure in plain words', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const err = await api.health().catch((e) => e)
    expect(err.code).toBe('network_error')
    expect(err.message).toMatch(/Cannot reach/)
  })

  it('returns the health body even with status 503', async () => {
    vi.stubGlobal('fetch', mockFetch(503, { status: 'error', db: { status: 'error' }, ai: null }))
    await expect(api.health()).resolves.toMatchObject({ status: 'error' })
  })

  it('handles a non-JSON error body', async () => {
    vi.stubGlobal('fetch', mockFetch(502, '<html>bad gateway</html>'))
    const err = await api.getSettings().catch((e) => e)
    expect(err.status).toBe(502)
    expect(err.code).toBe('http_error')
  })

  it('encodes backup names in download URLs', () => {
    expect(api.downloadUrl('a b.zip')).toBe('/api/v1/backups/a%20b.zip/download')
  })
})
