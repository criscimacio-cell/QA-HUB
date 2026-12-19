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
  /** The whole error response, e.g. the template `fallback` sent with AI errors. */
  body: unknown

  constructor(status: number, code: string, message: string, details: ErrorDetail[] = [], body: unknown = null) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
    this.body = body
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
      data,
    )
  }
  return data as T
}

// ---- Phase 2: templates, tickets, test cases ----------------------------------

export interface FieldDef {
  key: string
  label: string
  required: boolean
  help: string
  multiline: boolean
}

export interface Template {
  id: string
  name: string
  ticket_type: string
  fields: FieldDef[]
  is_builtin: boolean
  updated_at: string
}

export type Severity = 'S1' | 'S2' | 'S3' | 'S4'

export interface Draft {
  body: Record<string, string>
  missing_fields: string[]
  source: 'template' | 'ai'
  assumptions: string[]
  questions: string[]
  severity_suggested: Severity | null
  notes: string[]
  model?: string
  prompt_hash?: string
  duration_ms?: number
}

export interface SensitiveMatch {
  field: string
  kind: string
  label: string
  excerpt: string
}

export interface TicketVersionInfo {
  version_no: number
  source: string
  ai_model: string | null
  created_at: string
}

export interface TicketVersion extends TicketVersionInfo {
  body: Record<string, string>
  missing_fields: string[]
}

export interface Ticket {
  id: string
  template_id: string
  ticket_type: string
  title: string
  module: string | null
  environment: string | null
  status: 'draft' | 'final' | 'archived'
  severity_suggested: Severity | null
  created_at: string
  updated_at: string
  current: TicketVersion
  versions: TicketVersionInfo[]
}

export interface TicketSummary {
  id: string
  ticket_type: string
  title: string
  module: string | null
  status: string
  current_version_no: number
  updated_at: string
}

export interface SaveTicket {
  template_id: string
  body: Record<string, string>
  source: 'manual' | 'template' | 'ai'
  severity_suggested?: Severity | null
  ai_model?: string | null
  ai_prompt_hash?: string | null
  acknowledge_sensitive?: boolean
}

export type RenderFormat = 'plain' | 'markdown' | 'wiki'
export type Detail = 'concise' | 'detailed'

export interface Step {
  action: string
  expected: string
}

export type ReviewStatus = 'draft' | 'reviewed' | 'needs_clarification'

export interface TestCase {
  id: string
  case_key: string
  requirement_ref: string | null
  module: string | null
  scenario: string
  case_type: string
  priority: 'P1' | 'P2' | 'P3' | 'P4'
  preconditions: string
  test_data: string
  steps: Step[]
  expected_result: string
  clarification: string | null
  review_status: ReviewStatus
  source: 'manual' | 'rules' | 'ai'
}

export interface Gap {
  id: string
  requirement_ref: string | null
  text: string
  status: 'open' | 'answered' | 'dropped'
  answer: string | null
}

export interface Suite {
  id: string
  name: string
  requirement_source: string
  requirement_ref: string | null
  created_at: string
  updated_at: string
  cases: TestCase[]
  gaps: Gap[]
  ai?: { added: number; skipped: number; model: string }
}

export interface SuiteSummary {
  id: string
  name: string
  case_count: number
  updated_at: string
}

export interface Analysis {
  testable_statements: { ref: string; text: string; modal: string; ambiguous: string[] }[]
  other_sentences: string[]
  ambiguous_terms: { term: string; requirement_ref: string; sentence: string }[]
  gaps: { requirement_ref: string | null; text: string }[]
}

const enc = encodeURIComponent

export const api = {
  health: () => request<Health>('GET', '/health'),
  getSettings: () => request<Settings>('GET', '/settings'),
  patchSettings: (patch: SettingsPatch) => request<Settings>('PATCH', '/settings', patch),
  listBackups: () => request<{ items: Backup[] }>('GET', '/backups'),
  createBackup: () => request<Backup>('POST', '/backups'),
  verifyBackup: (name: string) => request<VerifyResult>('POST', '/backups/verify', { name }),
  downloadUrl: (name: string) => `/api/v1/backups/${encodeURIComponent(name)}/download`,

  listTemplates: () => request<{ items: Template[] }>('GET', '/templates'),
  createTemplate: (t: Pick<Template, 'name' | 'ticket_type' | 'fields'>) => request<Template>('POST', '/templates', t),
  updateTemplate: (id: string, t: Pick<Template, 'name' | 'ticket_type' | 'fields'>) =>
    request<Template>('PUT', `/templates/${enc(id)}`, t),
  deleteTemplate: (id: string) => request<null>('DELETE', `/templates/${enc(id)}`),

  scanSensitive: (fields: Record<string, string>) =>
    request<{ matches: SensitiveMatch[] }>('POST', '/sensitive/scan', { fields }),
  templateDraft: (template_id: string, fields: Record<string, string>, confirmed_fields: string[]) =>
    request<Draft>('POST', '/tickets/draft', { template_id, fields, confirmed_fields }),
  aiDraft: (template_id: string, observation: string, fields: Record<string, string>, confirmed_fields: string[]) =>
    request<Draft>('POST', '/ai/ticket-draft', { template_id, observation, fields, confirmed_fields }),
  listTickets: (q = '') => request<{ items: TicketSummary[] }>('GET', `/tickets${q ? `?q=${enc(q)}` : ''}`),
  getTicket: (id: string) => request<Ticket>('GET', `/tickets/${enc(id)}`),
  getTicketVersion: (id: string, n: number) => request<TicketVersion>('GET', `/tickets/${enc(id)}/versions/${n}`),
  saveTicket: (t: SaveTicket) => request<Ticket>('POST', '/tickets', t),
  addTicketVersion: (id: string, v: Omit<SaveTicket, 'template_id' | 'severity_suggested'>) =>
    request<Ticket>('POST', `/tickets/${enc(id)}/versions`, v),
  setTicketStatus: (id: string, status: Ticket['status']) => request<Ticket>('PATCH', `/tickets/${enc(id)}`, { status }),
  deleteTicket: (id: string) => request<null>('DELETE', `/tickets/${enc(id)}`),
  renderTicket: (id: string, format: RenderFormat, detail: Detail, version_no?: number) =>
    request<{ text: string }>(
      'GET',
      `/tickets/${enc(id)}/render?format=${format}&detail=${detail}${version_no ? `&version_no=${version_no}` : ''}`,
    ),
  ticketExportUrl: (id: string, format: 'pdf' | 'md' | 'txt') => `/api/v1/tickets/${enc(id)}/export?format=${format}`,

  analyzeRequirements: (text: string) => request<Analysis>('POST', '/requirements/analyze', { text }),
  createSuite: (s: { name: string; requirement_text: string; module?: string; generate?: 'rules' | 'none' }) =>
    request<Suite>('POST', '/test-suites', s),
  listSuites: () => request<{ items: SuiteSummary[] }>('GET', '/test-suites'),
  getSuite: (id: string) => request<Suite>('GET', `/test-suites/${enc(id)}`),
  deleteSuite: (id: string) => request<null>('DELETE', `/test-suites/${enc(id)}`),
  addCase: (id: string, c: Partial<TestCase> & { scenario: string; expected_result: string }) =>
    request<Suite>('POST', `/test-suites/${enc(id)}/cases`, c),
  patchCase: (id: string, caseId: string, patch: Partial<Omit<TestCase, 'id' | 'case_key' | 'source'>>) =>
    request<Suite>('PATCH', `/test-suites/${enc(id)}/cases/${enc(caseId)}`, patch),
  deleteCase: (id: string, caseId: string) => request<null>('DELETE', `/test-suites/${enc(id)}/cases/${enc(caseId)}`),
  patchGap: (id: string, gapId: string, patch: { status: Gap['status']; answer?: string | null }) =>
    request<Suite>('PATCH', `/test-suites/${enc(id)}/gaps/${enc(gapId)}`, patch),
  aiCases: (id: string) => request<Suite>('POST', `/test-suites/${enc(id)}/ai-cases`),
  suiteExportUrl: (id: string, format: 'csv' | 'xlsx' | 'pdf') => `/api/v1/test-suites/${enc(id)}/export?format=${format}`,
}
