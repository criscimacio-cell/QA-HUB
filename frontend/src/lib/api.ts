// Small client for the backend API. Every error becomes an ApiError with the
// backend's error format (docs/planning/13_API_CONTRACTS.md).

export type Theme = 'light' | 'dark' | 'system'

export interface Settings {
  theme: Theme
  ai_enabled: boolean
  ai_model: string
  ai_timeout_s: number
  schema_version: number
  updated_at: string
}

export type SettingsPatch = Partial<Pick<Settings, 'theme' | 'ai_enabled' | 'ai_model' | 'ai_timeout_s'>>

export type AiStatus = 'disabled' | 'unavailable' | 'model_missing' | 'available'

export interface Health {
  status: 'ok' | 'error'
  app_version: string
  db: { status: 'ok' | 'error'; schema_version: number | null }
  ai: { status: AiStatus; model: string; message: string } | null
}

export interface Backup {
  name: string
  size_bytes: number
  created_at: string
}

export interface VerifyResult {
  name: string
  valid: boolean
  checks: { name: string; ok: boolean; detail: string }[]
  manifest: Record<string, unknown> | null
}

export interface ErrorDetail {
  field: string | null
  issue: string
}

export class ApiError extends Error {
  status: number
  code: string
  details: ErrorDetail[]

  constructor(status: number, code: string, message: string, details: ErrorDetail[] = []) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'network_error', 'Cannot reach the QA Companion server. Is it running?')
  }
  const text = await response.text()
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = null
  }
  // Health answers 503 with a normal body when the database is down.
  if (!response.ok && !(path === '/health' && data && typeof data === 'object' && 'db' in data)) {
    const err = (data as { error?: { code?: string; message?: string; details?: ErrorDetail[] } } | null)?.error
    throw new ApiError(
      response.status,
      err?.code ?? 'http_error',
      err?.message ?? `Request failed (${response.status}).`,
      err?.details ?? [],
    )
  }
  return data as T
}

export const api = {
  health: () => request<Health>('GET', '/health'),
  getSettings: () => request<Settings>('GET', '/settings'),
  patchSettings: (patch: SettingsPatch) => request<Settings>('PATCH', '/settings', patch),
  listBackups: () => request<{ items: Backup[] }>('GET', '/backups'),
  createBackup: () => request<Backup>('POST', '/backups'),
  verifyBackup: (name: string) => request<VerifyResult>('POST', '/backups/verify', { name }),
  downloadUrl: (name: string) => `/api/v1/backups/${encodeURIComponent(name)}/download`,
}
