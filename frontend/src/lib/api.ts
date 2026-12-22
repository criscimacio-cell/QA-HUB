// Small client for the backend API. Every error becomes an ApiError with the
// backend's error format (docs/planning/13_API_CONTRACTS.md).

export type Theme = 'light' | 'dark' | 'system'
export type Accent = 'crimson' | 'plum' | 'indigo' | 'petrol' | 'graphite' | 'green'

export interface Settings {
  theme: Theme
  accent: Accent
  ai_enabled: boolean
  ai_model: string
  ai_timeout_s: number
  ai_vision_model: string
  schema_version: number
  updated_at: string
}

export type SettingsPatch = Partial<Pick<Settings, 'theme' | 'accent' | 'ai_enabled' | 'ai_model' | 'ai_timeout_s' | 'ai_vision_model'>>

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

// How many requests are in flight, for the loading bar at the top of the page.
let inFlight = 0
const listeners = new Set<(n: number) => void>()
export function onRequestsInFlight(fn: (n: number) => void): () => void {
  listeners.add(fn)
  fn(inFlight)
  return () => listeners.delete(fn)
}
const bump = (d: number) => {
  inFlight = Math.max(0, inFlight + d)
  for (const fn of listeners) fn(inFlight)
}

async function request<T>(method: string, path: string, body?: unknown, raw?: Blob): Promise<T> {
  bump(1)
  try {
    return await send<T>(method, path, body, raw)
  } finally {
    bump(-1)
  }
}

async function send<T>(method: string, path: string, body?: unknown, raw?: Blob): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      headers: raw
        ? { 'content-type': 'application/octet-stream' }
        : body === undefined
          ? undefined
          : { 'content-type': 'application/json' },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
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
  review_due_on: string | null
  review_due: boolean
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
  review: ReviewOutcome | null
  results: { id: string; correct: boolean; your_answer: Answer; correct_answer: Answer; explanation: string }[]
}

export interface ReviewOutcome {
  counted: boolean
  scheduled: boolean
  result: 'passed' | 'missed' | null
  stage: number
  next_due_on: string
}

export interface ReviewItem {
  lesson_key: string
  title: string
  track: string
  minutes: number
  stage: number
  due_on: string
  days_overdue: number
  last_result: 'passed' | 'missed' | null
}

export interface Reviews {
  rule: string
  due: ReviewItem[]
  upcoming: ReviewItem[]
  scheduled_total: number
}

export type CheckLevel = 'fix' | 'tip' | 'good'

export interface TicketCheck {
  id: string
  level: CheckLevel
  message: string
  field: string | null
  lesson_key: string | null
  lesson_title: string | null
}

export interface TicketCheckResult {
  checks: TicketCheck[]
  counts: Record<CheckLevel, number>
  note: string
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
  state?: 'available' | 'turned_off' | 'docker_missing' | 'daemon_unreachable' | 'not_rootless' | 'image_missing'
  reason: string
  decision: string
  setup?: string[]
}

export interface AutomationLab {
  key: string
  title: string
  summary: string
  spec: string
  starter: string
  runner: RunnerStatus
}

export interface RunResult {
  outcome: 'ok' | 'invalid_tests' | 'load_error' | 'timeout' | 'crashed'
  message: string
  tests_run?: number
  caught?: number
  total?: number
  reference?: { failures: number; errors: number; detail: string }
  variants?: { label: string; caught: boolean }[]
  output: string
  duration_ms?: number
}

export interface AutomationDefect {
  id: string
  rule: string
  title: string
  explanation: string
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
  reviews: () => request<Reviews>('GET', '/reviews'),
  checkTicket: (template_id: string, body: Record<string, string>, confirmed_fields?: string[]) =>
    request<TicketCheckResult>('POST', '/tickets/check', { template_id, body, confirmed_fields }),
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

  // ---- Phase 5 ----
  uploadAttachment: (ownerType: 'ticket' | 'knowledge', ownerId: string, file: Blob, name: string, redacted = false) =>
    request<Attachment>(
      'POST',
      `/attachments?owner_type=${ownerType}&owner_id=${enc(ownerId)}&name=${enc(name)}&redacted=${redacted}`,
      undefined,
      file,
    ),
  listAttachments: (ownerType: 'ticket' | 'knowledge', ownerId: string) =>
    request<{ items: Attachment[] }>('GET', `/attachments?owner_type=${ownerType}&owner_id=${enc(ownerId)}`),
  deleteAttachment: (id: string) => request<null>('DELETE', `/attachments/${enc(id)}`),
  attachmentUrl: (id: string) => `/api/v1/attachments/${enc(id)}/download`,
  analyzeAttachment: (attachment_id: string) =>
    request<FileAnalysis>('POST', '/ai/analyze-attachment', { attachment_id }),

  listKnowledge: (filter: { kind?: KnowledgeKind | ''; module?: string } = {}) => {
    const q = new URLSearchParams()
    if (filter.kind) q.set('kind', filter.kind)
    if (filter.module) q.set('module', filter.module)
    const qs = q.toString()
    return request<{ items: KnowledgeItem[]; modules: string[] }>('GET', `/knowledge${qs ? `?${qs}` : ''}`)
  },
  getKnowledge: (id: string) => request<KnowledgeItem>('GET', `/knowledge/${enc(id)}`),
  createKnowledge: (k: KnowledgeInput) => request<KnowledgeItem>('POST', '/knowledge', k),
  updateKnowledge: (id: string, k: KnowledgeInput) => request<KnowledgeItem>('PUT', `/knowledge/${enc(id)}`, k),
  pinKnowledge: (id: string, pinned: boolean) =>
    request<KnowledgeItem>('PATCH', `/knowledge/${enc(id)}`, { pinned }),
  listReference: () => request<{ items: ReferenceSummary[] }>('GET', '/knowledge/reference'),
  getReference: (key: string) => request<ReferenceDoc>('GET', `/knowledge/reference/${enc(key)}`),
  deleteKnowledge: (id: string) => request<null>('DELETE', `/knowledge/${enc(id)}`),
  uploadKnowledge: (file: Blob, name: string, kind: KnowledgeKind = 'other', module = '') =>
    request<KnowledgeItem & { extracted_chars: number }>(
      'POST',
      `/knowledge/upload?name=${enc(name)}&kind=${enc(kind)}&module=${enc(module)}`,
      undefined,
      file,
    ),
  askKnowledge: (question: string) => request<KnowledgeAnswer>('POST', '/knowledge/ask', { question }),
  search: (q: string) => request<{ query: string; results: SearchResult[] }>('GET', `/search?q=${enc(q)}`),

  uploadBackup: (file: Blob) => request<Backup>('POST', '/backups/upload', undefined, file),
  restoreBackup: (name: string) => request<RestoreResult>('POST', '/backups/restore', { name, confirm: true }),

  runSql: (sql: string) => request<SqlResult>('POST', '/tools/sql', { sql }),
  // ---- My tools (the user's own tools in their private folder) ----
  listMyTools: () => request<MyToolList>('GET', '/my-tools'),
  createMyToolRun: (toolId: string) => request<{ run_id: string }>('POST', `/my-tools/${enc(toolId)}/runs`),
  uploadMyToolInput: (runId: string, inputId: string, file: File) =>
    request<{ input_id: string; file: string; size_bytes: number }>(
      'PUT',
      `/my-tools/runs/${enc(runId)}/inputs/${enc(inputId)}?name=${enc(file.name)}`,
      undefined,
      file,
    ),
  startMyToolRun: (runId: string, values: Record<string, string>) =>
    request<MyToolRunResult>('POST', `/my-tools/runs/${enc(runId)}/start`, { values }),
  myToolOutputUrl: (runId: string, path: string) => `/api/v1/my-tools/runs/${enc(runId)}/file?path=${enc(path)}`,
  myToolZipUrl: (runId: string) => `/api/v1/my-tools/runs/${enc(runId)}/zip`,
  deleteMyToolRun: (runId: string) => request<null>('DELETE', `/my-tools/runs/${enc(runId)}`),
  myToolServer: (toolId: string) => request<MyToolServer>('GET', `/my-tools/${enc(toolId)}/server`),
  startMyToolServer: (toolId: string) => request<MyToolServer>('POST', `/my-tools/${enc(toolId)}/server/start`),
  stopMyToolServer: (toolId: string) => request<MyToolServer>('POST', `/my-tools/${enc(toolId)}/server/stop`),
  sqlSchema: () => request<{ tables: { name: string; columns: { name: string; type: string }[] }[]; note: string }>(
    'GET',
    '/tools/sql/schema',
  ),

  runnerStatus: (fresh = false) => request<RunnerStatus>('GET', `/labs/runner${fresh ? '?fresh=true' : ''}`),
  automationLab: () => request<AutomationLab>('GET', '/labs/automation'),
  automationRun: (code: string) => request<RunResult>('POST', '/labs/automation/run', { code }),
  automationDefects: () => request<{ items: AutomationDefect[] }>('GET', '/labs/automation/defects'),

  suiteExportUrl: (id: string, format: 'csv' | 'xlsx' | 'pdf') => `/api/v1/test-suites/${enc(id)}/export?format=${format}`,
}

export interface Attachment {
  id: string
  name: string
  mime_type: string
  size_bytes: number
  sha256: string
  redacted: boolean
  owner_type: string
  owner_id: string
  created_at: string
}

export interface FileAnalysis {
  source: 'ai'
  label: string
  model: string
  duration_ms: number
  visible_text: string
  observations: string[]
  possible_issue: string | null
  sensitive_warnings: string[]
}

export type KnowledgeKind =
  | 'business_rule'
  | 'environment'
  | 'test_data'
  | 'known_issue'
  | 'release_notes'
  | 'how_to'
  | 'checklist'
  | 'meeting'
  | 'other'

export interface KnowledgeInput {
  title: string
  body: string
  kind?: KnowledgeKind
  module?: string
  pinned?: boolean
}

export interface ReferenceSummary {
  key: string
  title: string
  summary: string
  group: string
  reviewed: boolean
}

export interface ReferenceDoc extends ReferenceSummary {
  body: string
}

export interface KnowledgeItem {
  id: string
  title: string
  body: string
  kind: KnowledgeKind
  module: string
  pinned: boolean
  source_type: 'note' | 'upload'
  attachment_id: string | null
  attachment?: Attachment | null
  created_at: string
  updated_at: string
}

export interface KnowledgeSource {
  label: string
  id: string
  title: string
  snippet: string
}

export interface KnowledgeAnswer {
  source: 'ai' | 'search'
  answer: string | null
  unsure?: boolean
  citations?: string[]
  dropped_citations?: string[]
  sources: KnowledgeSource[]
  model?: string
  message?: string
}

export interface SearchResult {
  kind: 'ticket' | 'test_suite' | 'knowledge' | 'checklist' | 'note' | 'lesson' | 'dictionary'
  title: string
  detail: string
  url: string
}

export interface RestoreResult {
  name: string
  schema_version_before: number
  schema_version_after: number
  attachments_restored: number
  pre_restore_copy: string
  message: string
}

export interface SqlResult {
  columns: string[]
  rows: (string | number | null)[][]
  truncated: boolean
  changes: number
}

export interface MyToolInput {
  id: string
  label: string
  type: 'file' | 'folder' | 'text' | 'number' | 'select'
  help: string
  optional: boolean
  default: string | null
  accept: string | null
  options: string[]
}

export interface MyTool {
  id: string
  name: string
  description: string
  notes: string
  kind: 'page' | 'script' | 'server' | null
  problems: string[]
  inputs: MyToolInput[]
  page_url: string | null
  port: number | null
}

export interface MyToolList {
  folder: string
  items: MyTool[]
}

export interface MyToolOutput {
  path: string
  size_bytes: number
}

export interface MyToolRunResult {
  run_id: string
  exit_code: number | null
  timed_out: boolean
  duration_ms: number
  stdout: string
  stderr: string
  outputs: MyToolOutput[]
}

export interface MyToolServer {
  running: boolean
  started_here: boolean
  url: string
  log_tail?: string
}
