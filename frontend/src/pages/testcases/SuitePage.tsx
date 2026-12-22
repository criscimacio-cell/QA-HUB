import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import Button, { LinkButton } from '../../components/Button'
import Card from '../../components/Card'
import { SelectField, TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import StatusBadge from '../../components/StatusBadge'
import { api, ApiError, type Gap, type ReviewStatus, type Suite, type TestCase } from '../../lib/api'
import { formatDate } from '../../lib/format'
import { useSettings } from '../../lib/settings'
import { usePageTitle } from '../PageTitle'
import Loading from '../../components/Loading'

const CASE_TYPES = [
  'positive',
  'negative',
  'boundary',
  'business_rule',
  'security',
  'integration',
  'regression',
  'accessibility',
  'performance',
].map((v) => ({ value: v, label: v.replace('_', ' ') }))
const PRIORITIES = ['P1', 'P2', 'P3', 'P4'].map((v) => ({ value: v, label: v }))
const REVIEW: { value: ReviewStatus; label: string }[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'needs_clarification', label: 'Needs clarification' },
]
const REVIEW_TONE = { draft: 'neutral', reviewed: 'good', needs_clarification: 'warn' } as const

export default function SuitePage() {
  const { id = '' } = useParams()
  const [suite, setSuite] = useState<Suite | null>(null)
  const [error, setError] = useState('')
  usePageTitle(suite ? suite.name : 'Test suite')

  const load = useCallback(() => {
    api
      .getSuite(id)
      .then(setSuite)
      .catch((e: ApiError) => setError(e.message))
  }, [id])
  useEffect(load, [load])

  if (error && !suite) {
    return (
      <div className="max-w-3xl space-y-4">
        <h1>Test suite</h1>
        <Notice tone="error">{error}</Notice>
        <Link to="/test-cases" className="underline">
          Back to Test Cases
        </Link>
      </div>
    )
  }
  if (!suite) return <Loading label="Loading suite…" lines={6} />

  const reviewed = suite.cases.filter((c) => c.review_status === 'reviewed').length
  return (
    <div className="space-y-6">
      <p>
        <Link to="/test-cases" className="text-accent-700 underline dark:text-accent-300">
          ← All suites
        </Link>
      </p>
      <h1>{suite.name}</h1>
      <p>
        {suite.cases.length} cases, {reviewed} reviewed · updated {formatDate(suite.updated_at)}
      </p>
      <Card title="Requirement">
        <pre className="whitespace-pre-wrap text-sm">{suite.requirement_source}</pre>
      </Card>
      <Gaps suite={suite} onChange={setSuite} />
      <Cases suite={suite} onChange={setSuite} />
      <Export suite={suite} />
    </div>
  )
}

function Gaps({ suite, onChange }: { suite: Suite; onChange: (s: Suite) => void }) {
  if (!suite.gaps.length) return null
  const open = suite.gaps.filter((g) => g.status === 'open').length
  return (
    <Card title="Open questions">
      <p className="mb-2 text-sm">
        {open} of {suite.gaps.length} still open. Ask the product owner or analyst; record the answer here.
      </p>
      <ul className="space-y-3">
        {suite.gaps.map((g) => (
          <GapItem key={g.id} suiteId={suite.id} gap={g} onChange={onChange} />
        ))}
      </ul>
    </Card>
  )
}

function GapItem({ suiteId, gap, onChange }: { suiteId: string; gap: Gap; onChange: (s: Suite) => void }) {
  const [answer, setAnswer] = useState(gap.answer ?? '')
  const [error, setError] = useState('')
  async function set(status: Gap['status']) {
    try {
      onChange(await api.patchGap(suiteId, gap.id, { status, answer: answer.trim() || null }))
      setError('')
    } catch (e) {
      setError((e as ApiError).message)
    }
  }
  return (
    <li className="rounded border border-slate-300 p-3 dark:border-slate-700">
      <p>
        <StatusBadge tone={gap.status === 'open' ? 'warn' : gap.status === 'answered' ? 'good' : 'neutral'}>
          {gap.status}
        </StatusBadge>{' '}
        {gap.text}
      </p>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <div className="min-w-64 flex-1">
          <TextField label="Answer" value={answer} onChange={setAnswer} />
        </div>
        <Button variant="secondary" onClick={() => void set('answered')} disabled={!answer.trim()}>
          Save answer
        </Button>
        <Button variant="secondary" onClick={() => void set('dropped')}>
          Not relevant
        </Button>
        {gap.status !== 'open' && (
          <Button variant="secondary" onClick={() => void set('open')}>
            Reopen
          </Button>
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </li>
  )
}

function Cases({ suite, onChange }: { suite: Suite; onChange: (s: Suite) => void }) {
  const { settings } = useSettings()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function aiCases() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const s = await api.aiCases(suite.id)
      onChange(s)
      if (s.ai) {
        setMessage(
          `AI (${s.ai.model}) added ${s.ai.added} cases` +
            (s.ai.skipped ? `; skipped ${s.ai.skipped} that did not match a requirement or repeated one.` : '.'),
        )
      }
    } catch (e) {
      setError(`${(e as ApiError).message} Your cases are unchanged.`)
    } finally {
      setBusy(false)
    }
  }

  async function addManual() {
    try {
      onChange(await api.addCase(suite.id, { scenario: 'New case', expected_result: 'Not provided' }))
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  return (
    <Card title="Test cases">
      <div className="mb-3 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => void addManual()}>
          Add a case
        </Button>
        <Button onClick={() => void aiCases()} loading={busy} disabled={!settings?.ai_enabled}>
          {busy ? 'Drafting… (up to a minute)' : 'Add AI-drafted cases'}
        </Button>
      </div>
      <p role="status" className="text-sm">
        {message}
      </p>
      {error && <Notice tone="error">{error}</Notice>}
      {suite.cases.length === 0 && <p>No cases yet.</p>}
      <ul className="space-y-2">
        {suite.cases.map((c) => (
          <CaseItem key={c.id} suiteId={suite.id} c={c} onChange={onChange} />
        ))}
      </ul>
    </Card>
  )
}

function CaseItem({ suiteId, c, onChange }: { suiteId: string; c: TestCase; onChange: (s: Suite) => void }) {
  const [form, setForm] = useState(c)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  useEffect(() => setForm(c), [c])

  function set<K extends keyof TestCase>(k: K, v: TestCase[K]) {
    setForm((f) => ({ ...f, [k]: v }))
    setSaved('')
  }

  async function save() {
    if (!form.scenario.trim() || !form.expected_result.trim()) {
      setError('Scenario and expected result cannot be empty. Write "Not provided" if unknown.')
      return
    }
    try {
      onChange(
        await api.patchCase(suiteId, c.id, {
          scenario: form.scenario,
          case_type: form.case_type,
          priority: form.priority,
          preconditions: form.preconditions,
          test_data: form.test_data,
          steps: form.steps.filter((s) => s.action.trim()),
          expected_result: form.expected_result,
          clarification: form.clarification?.trim() || null,
          review_status: form.review_status,
          requirement_ref: form.requirement_ref,
        }),
      )
      setError('')
      setSaved('Saved.')
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  async function remove() {
    try {
      await api.deleteCase(suiteId, c.id)
      onChange(await api.getSuite(suiteId))
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  return (
    <li>
      <details className="rounded border border-slate-300 dark:border-slate-700">
        <summary className="cursor-pointer px-3 py-2">
          <strong>{c.case_key}</strong> {c.requirement_ref ? `[${c.requirement_ref}] ` : ''}
          {c.scenario} <StatusBadge tone={REVIEW_TONE[c.review_status]}>{c.review_status.replace('_', ' ')}</StatusBadge>{' '}
          <span className="text-sm text-slate-600 dark:text-slate-300">
            {c.case_type.replace('_', ' ')} · {c.priority} · from {c.source}
          </span>
        </summary>
        <div className="space-y-3 border-t border-slate-300 p-3 dark:border-slate-700">
          <TextField label="Scenario" value={form.scenario} onChange={(v) => set('scenario', v)} required />
          <div className="flex flex-wrap gap-4">
            <SelectField label="Type" value={form.case_type} onChange={(v) => set('case_type', v)} options={CASE_TYPES} />
            <SelectField
              label="Priority"
              value={form.priority}
              onChange={(v) => set('priority', v as TestCase['priority'])}
              options={PRIORITIES}
            />
            <SelectField
              label="Review"
              value={form.review_status}
              onChange={(v) => set('review_status', v as ReviewStatus)}
              options={REVIEW}
            />
          </div>
          <TextField label="Preconditions" value={form.preconditions} onChange={(v) => set('preconditions', v)} multiline />
          <TextField label="Test data" value={form.test_data} onChange={(v) => set('test_data', v)} />
          <fieldset className="space-y-2">
            <legend className="font-medium">Steps</legend>
            {form.steps.map((s, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <TextField
                  label={`Step ${i + 1} action`}
                  value={s.action}
                  onChange={(v) => set('steps', form.steps.map((x, j) => (j === i ? { ...x, action: v } : x)))}
                />
                <TextField
                  label={`Step ${i + 1} expected`}
                  value={s.expected}
                  onChange={(v) => set('steps', form.steps.map((x, j) => (j === i ? { ...x, expected: v } : x)))}
                />
                <Button
                  variant="secondary"
                  className="self-end"
                  onClick={() => set('steps', form.steps.filter((_, j) => j !== i))}
                >
                  Remove step {i + 1}
                </Button>
              </div>
            ))}
            <Button variant="secondary" onClick={() => set('steps', [...form.steps, { action: '', expected: '' }])}>
              Add step
            </Button>
          </fieldset>
          <TextField
            label="Expected result"
            value={form.expected_result}
            onChange={(v) => set('expected_result', v)}
            multiline
            required
          />
          <TextField
            label="Question to clarify"
            value={form.clarification ?? ''}
            onChange={(v) => set('clarification', v)}
            help="Leave empty when nothing is unclear."
          />
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void save()}>Save {c.case_key}</Button>
            <Button variant="danger" onClick={() => void remove()}>
              Delete {c.case_key}
            </Button>
            <span role="status" className="text-sm">
              {saved}
            </span>
          </div>
        </div>
      </details>
    </li>
  )
}

function Export({ suite }: { suite: Suite }) {
  const navigate = useNavigate()
  const [confirm, setConfirm] = useState(false)
  return (
    <Card title="Export">
      <div className="flex flex-wrap gap-2">
        <LinkButton href={api.suiteExportUrl(suite.id, 'xlsx')}>Download Excel</LinkButton>
        <LinkButton href={api.suiteExportUrl(suite.id, 'csv')}>Download CSV</LinkButton>
        <LinkButton href={api.suiteExportUrl(suite.id, 'pdf')}>Download PDF</LinkButton>
        <span className="flex-1" aria-hidden="true" />
        {!confirm ? (
          <Button variant="danger" onClick={() => setConfirm(true)}>
            Delete suite
          </Button>
        ) : (
          <>
            <Button variant="danger" onClick={() => void api.deleteSuite(suite.id).then(() => navigate('/test-cases'))}>
              Yes, delete suite
            </Button>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              Keep it
            </Button>
          </>
        )}
      </div>
    </Card>
  )
}
