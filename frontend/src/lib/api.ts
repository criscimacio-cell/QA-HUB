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

// ---- Phase 3: Academy -----------------------------------------------------------------

export interface LessonSummary {
  key: string
  title: string
  level: string
  minutes: number
  reviewed: boolean
  prerequisites: string[]
  mastered: boolean
  best_score_pct: number | null
  attempts: number
  last_attempt_at: string | null
}

export interface Track {
  key: string
  number: number
  title: string
  description: string
  lessons: LessonSummary[]
}

export interface Term {
  term: string
  slug: string
  plain: string
  analogy?: string
  technical?: string
  taglish: string
  related?: string[]
  lesson?: string
  lesson_title?: string | null
}

export interface Lesson extends LessonSummary {
  track: string
  reviewed_by: string | null
  reviewed_on: string | null
  body: string
  prerequisite_titles: { key: string; title: string; mastered: boolean }[]
  terms: Term[]
  has_quiz: boolean
  previous: string | null
  next: string | null
}

export type QuestionType = 'single' | 'multi' | 'order' | 'true_false'

export interface Question {
  id: string
  type: QuestionType
  prompt: string
  hint: string
  choices?: { id: string; text: string }[]
}

export interface Quiz {
  lesson: string
  pass_pct: number
  version: string
  questions: Question[]
}

export type Answer = (string | boolean)[]

export interface AttemptResult {
  score_pct: number
  passed: boolean
  pass_pct: number
  correct: number
  total: number
  mastered: boolean
  results: { id: string; correct: boolean; your_answer: Answer; correct_answer: Answer; explanation: string }[]
}

export interface Progress {
  rule: string
  lessons_total: number
  lessons_mastered: number
  tracks: { key: string; title: string; total: number; mastered: number; lessons: LessonSummary[] }[]
  recent_attempts: { lesson_key: string; title: string; score_pct: number; passed: boolean; created_at: string }[]
}

export interface Note {
  id: string
  lesson_key: string | null
  title: string
  body: string
  created_at: string
  updated_at: string
}

export interface MentorMatch {
  kind: 'lesson' | 'dictionary'
  lesson_key: string | null
  lesson_title: string
  section: string
  text: string
}

export interface MentorAnswer {
  source: 'ai' | 'lessons'
  answer: string | null
  unsure?: boolean
  sections?: string[]
  model?: string
  duration_ms?: number
  matches: MentorMatch[]
  message: string
}

// ---- Phase 4: labs ---------------------------------------------------------------------

export interface RunnerStatus {
  available: boolean
  reason: string
  decision: string
}

export interface LabSummary {
  key: string
  title: string
  summary: string
  defect_count: number
  best_score_pct: number | null
  completed: number
  lesson_keys: string[]
}

export interface LabDetail extends LabSummary {
  objective: string
  contract: string[]
  actions: string[]
  sessions?: { id: string; mode: string; seed: number; started_at: string; finished_at: string | null; score_pct: number | null }[]
}

export interface LabDefect {
  id: string
  title: string
  severity: string
  contract_ref: string
  how_to_find: string
  explanation: string
}

export interface LabSession {
  id: string
  lab: LabDetail
  mode: 'guided' | 'independent'
  seed: number
  started_at: string
  finished_at: string | null
  view: Record<string, unknown>
  findings: { id: string; text: string; created_at: string }[]
  revealed: boolean
  score_pct: number | null
  found_defects: string[] | null
  tasks: { text: string; hint: string }[]
  defects?: LabDefect[]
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
  tracks: () => request<{ tracks: Track[]; content_problems: string[] }>('GET', '/academy/tracks'),
  lesson: (key: string) => request<Lesson>('GET', `/academy/lessons/${enc(key)}`),
  quiz: (key: string) => request<Quiz>('GET', `/academy/lessons/${enc(key)}/quiz`),
  submitQuiz: (key: string, answers: Record<string, Answer>) =>
    request<AttemptResult>('POST', `/academy/lessons/${enc(key)}/attempts`, { answers }),
  progress: () => request<Progress>('GET', '/progress'),
  dictionary: (q = '') => request<{ reviewed: boolean; items: Term[] }>('GET', `/dictionary${q ? `?q=${enc(q)}` : ''}`),
  listNotes: (lessonKey?: string) =>
    request<{ items: Note[] }>('GET', `/notes${lessonKey ? `?lesson_key=${enc(lessonKey)}` : ''}`),
  createNote: (n: { lesson_key?: string | null; title?: string; body: string }) => request<Note>('POST', '/notes', n),
  updateNote: (id: string, n: { lesson_key?: string | null; title?: string; body: string }) =>
    request<Note>('PUT', `/notes/${enc(id)}`, n),
  deleteNote: (id: string) => request<null>('DELETE', `/notes/${enc(id)}`),
  askMentor: (question: string, lesson_key: string | null, style: 'beginner' | 'professional') =>
    request<MentorAnswer>('POST', '/mentor/ask', { question, lesson_key, style }),

  labs: () => request<{ items: LabSummary[]; runner: RunnerStatus }>('GET', '/labs'),
  lab: (key: string) => request<LabDetail>('GET', `/labs/${enc(key)}`),
  startLab: (key: string, mode: 'guided' | 'independent', seed = 1) =>
    request<LabSession>('POST', `/labs/${enc(key)}/sessions`, { mode, seed }),
  labSession: (id: string) => request<LabSession>('GET', `/labs/sessions/${enc(id)}`),
  labAct: (id: string, action: string, params: Record<string, unknown>) =>
    request<{ result: Record<string, unknown>; session: LabSession }>('POST', `/labs/sessions/${enc(id)}/act`, {
      action,
      params,
    }),
  labReset: (id: string) => request<LabSession>('POST', `/labs/sessions/${enc(id)}/reset`),
  labAddFinding: (id: string, text: string) => request<LabSession>('POST', `/labs/sessions/${enc(id)}/findings`, { text }),
  labDeleteFinding: (id: string, fid: string) =>
    request<LabSession>('DELETE', `/labs/sessions/${enc(id)}/findings/${enc(fid)}`),
  labReveal: (id: string) => request<LabSession>('POST', `/labs/sessions/${enc(id)}/reveal`),
  labScore: (id: string, found: string[]) => request<LabSession>('POST', `/labs/sessions/${enc(id)}/score`, { found }),

  suiteExportUrl: (id: string, format: 'csv' | 'xlsx' | 'pdf') => `/api/v1/test-suites/${enc(id)}/export?format=${format}`,
}
