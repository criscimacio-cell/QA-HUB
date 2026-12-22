import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import Button from '../../components/Button'
import Card from '../../components/Card'
import { SelectField, TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { api, ApiError, type Draft, type SensitiveMatch, type Template, type TicketSummary } from '../../lib/api'
import { formatDate, SEVERITY_LABELS, TICKET_TYPE_LABELS } from '../../lib/format'
import { useSettings } from '../../lib/settings'
import { usePageTitle } from '../PageTitle'
import TicketCheckPanel from './TicketCheckPanel'
import { cleanBody, FieldsEditor, SensitiveWarning, sensitiveMatches } from './TicketEditor'
import { useUnsavedChanges } from '../../lib/useUnsavedChanges'

export default function TicketsPage() {
  usePageTitle('Tickets')
  const [templates, setTemplates] = useState<Template[]>([])
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    api
      .listTemplates()
      .then((r) => setTemplates(r.items))
      .catch((e: ApiError) => setLoadError(e.message))
  }, [])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1>Tickets</h1>
        <Link to="/tickets/templates" className="text-accent-700 underline dark:text-accent-300">
          Manage templates
        </Link>
      </div>
      <p className="max-w-3xl">
        Turn rough notes into a ticket. Nothing is guessed: anything you did not give is marked{' '}
        <strong>Not provided</strong>, and expected results are marked <strong>Proposed</strong> until you confirm them.
      </p>
      {loadError && <Notice tone="error">Templates could not be loaded: {loadError}</Notice>}
      {/* Wide screens: write on the left, saved tickets on the right. */}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {templates.length > 0 ? <NewTicket templates={templates} /> : <div />}
        <TicketHistory />
      </div>
    </div>
  )
}

function NewTicket({ templates }: { templates: Template[] }) {
  const { settings } = useSettings()
  const navigate = useNavigate()
  const [templateId, setTemplateId] = useState(
    templates.find((t) => t.id === 'builtin-defect')?.id ?? templates[0].id,
  )
  const template = useMemo(() => templates.find((t) => t.id === templateId)!, [templates, templateId])
  const [params] = useSearchParams()
  const [observation, setObservation] = useState(() => params.get('notes')?.slice(0, 20_000) ?? '')
  const [values, setValues] = useState<Record<string, string>>({})
  const [confirmedExpected, setConfirmedExpected] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [aiError, setAiError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'' | 'template' | 'ai' | 'save'>('')
  const [sensitive, setSensitive] = useState<SensitiveMatch[] | null>(null)

  const { allowNavigation } = useUnsavedChanges(
    observation.trim() !== '' || Object.values(values).some((v) => v.trim() !== ''),
  )

  const aiOn = settings?.ai_enabled ?? false
  const confirmed = confirmedExpected ? ['expected_result'] : []

  function chooseTemplate(id: string) {
    setTemplateId(id)
    setValues({})
    setDraft(null)
    setAiError('')
  }

  function apply(d: Draft) {
    setDraft(d)
    setValues(d.body)
  }

  async function fillFromTemplate() {
    setBusy('template')
    setError('')
    setAiError('')
    try {
      // Without AI, the notes fill an empty Issue field word for word (nothing invented).
      const fields = cleanBody(values)
      if (observation.trim() && !fields.issue && template.fields.some((f) => f.key === 'issue')) {
        fields.issue = observation.trim()
      }
      apply(await api.templateDraft(templateId, fields, confirmed))
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setBusy('')
    }
  }

  async function draftWithAi() {
    if (!observation.trim()) {
      setError('Write your rough notes first. The AI only uses what you write.')
      return
    }
    setBusy('ai')
    setError('')
    setAiError('')
    try {
      apply(await api.aiDraft(templateId, observation, cleanBody(values), confirmed))
    } catch (e) {
      const err = e as ApiError
      const fallback = (err.body as { fallback?: Draft } | null)?.fallback
      if (fallback) {
        apply(fallback)
        setAiError(`${err.message} The template draft is shown instead.`)
      } else {
        setError(err.message)
      }
    } finally {
      setBusy('')
    }
  }

  async function save(acknowledge = false) {
    setBusy('save')
    setError('')
    try {
      // Check first, so the warning appears before anything is sent for saving.
      if (!acknowledge) {
        const { matches } = await api.scanSensitive(cleanBody(values))
        if (matches.length) {
          setSensitive(matches)
          return
        }
      }
      const t = await api.saveTicket({
        template_id: templateId,
        body: cleanBody(values),
        source: draft?.source === 'ai' ? 'ai' : draft ? 'template' : 'manual',
        severity_suggested: draft?.severity_suggested ?? null,
        ai_model: draft?.model ?? null,
        ai_prompt_hash: draft?.prompt_hash ?? null,
        acknowledge_sensitive: acknowledge,
      })
      allowNavigation()
      navigate(`/tickets/${t.id}`)
    } catch (e) {
      const err = e as ApiError
      const matches = sensitiveMatches(err)
      if (matches) setSensitive(matches)
      else setError(err.message)
    } finally {
      setBusy('')
    }
  }

  const builtins = templates.filter((t) => t.is_builtin)
  const custom = templates.filter((t) => !t.is_builtin)
  const options = [
    ...builtins.map((t) => ({ value: t.id, label: t.name })),
    ...custom.map((t) => ({ value: t.id, label: `${t.name} (my template)` })),
  ]

  return (
    <Card title="New ticket">
      <div className="space-y-4">
        <SelectField label="Template" value={templateId} onChange={chooseTemplate} options={options} />
        <TextField
          label="Rough notes"
          value={observation}
          onChange={setObservation}
          multiline
          rows={4}
          help="What you saw, in your own words (English or Taglish). Steps are only filled if you write them."
        />
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={confirmedExpected} onChange={(e) => setConfirmedExpected(e.target.checked)} />
          The expected result is a confirmed rule (do not mark it Proposed)
        </label>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => void fillFromTemplate()} loading={busy === 'template'} disabled={busy !== ''}>
            {busy === 'template' ? 'Filling…' : 'Fill with template'}
          </Button>
          <Button onClick={() => void draftWithAi()} loading={busy === 'ai'} disabled={busy !== '' || !aiOn}>
            {busy === 'ai' ? 'Drafting… (up to a minute)' : 'Draft with AI'}
          </Button>
        </div>
        {!aiOn && (
          <p className="text-sm">
            Local AI is off in <Link to="/settings" className="underline">Settings</Link>. Template drafting still
            works.
          </p>
        )}
        <div role="status" aria-live="polite">
          {aiError && <Notice tone="warn" title="AI draft not available">{aiError}</Notice>}
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        {draft && <DraftInfo draft={draft} fields={template.fields.map((f) => f.key)} />}
        <FieldsEditor
          fields={template.fields}
          values={values}
          onChange={(k, v) => setValues((old) => ({ ...old, [k]: v }))}
          missing={draft?.missing_fields ?? []}
        />
        <TicketCheckPanel
          templateId={templateId}
          body={cleanBody(values)}
          fields={template.fields}
          confirmed={confirmed}
        />
        {sensitive ? (
          <SensitiveWarning
            matches={sensitive}
            busy={busy === 'save'}
            onConfirm={() => void save(true)}
            onCancel={() => setSensitive(null)}
          />
        ) : (
          <Button onClick={() => void save()} loading={busy === 'save'} disabled={busy !== ''}>
            {busy === 'save' ? 'Saving…' : 'Save ticket'}
          </Button>
        )}
      </div>
    </Card>
  )
}

function DraftInfo({ draft, fields }: { draft: Draft; fields: string[] }) {
  const missing = draft.missing_fields.filter((k) => fields.includes(k))
  return (
    <Notice tone="info" title={draft.source === 'ai' ? 'AI draft — check every line' : 'Template draft'}>
      {draft.source === 'ai' && (
        <p className="text-sm">
          Model {draft.model}
          {draft.duration_ms ? `, ${(draft.duration_ms / 1000).toFixed(1)} s` : ''}. Values you typed were kept.
        </p>
      )}
      {missing.length > 0 && <p>Not provided yet: {missing.join(', ')}.</p>}
      {draft.severity_suggested && (
        <p>
          Suggested severity: <strong>{SEVERITY_LABELS[draft.severity_suggested]}</strong> — a suggestion only;
          confirm with your team.
        </p>
      )}
      <List title="Checks on the AI draft" items={draft.notes} />
      <List title="Assumptions the AI made" items={draft.assumptions} />
      <List title="Questions to ask" items={draft.questions} />
    </Notice>
  )
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null
  return (
    <div>
      <p className="font-medium">{title}</p>
      <ul className="list-disc pl-6">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  )
}

function TicketHistory() {
  const [q, setQ] = useState('')
  const [items, setItems] = useState<TicketSummary[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const handle = setTimeout(() => {
      api
        .listTickets(q.trim())
        .then((r) => {
          setItems(r.items)
          setError('')
        })
        .catch((e: ApiError) => setError(e.message))
    }, 250)
    return () => clearTimeout(handle)
  }, [q])

  return (
    <Card title="Saved tickets">
      <TextField label="Search by title or module" value={q} onChange={setQ} />
      {error && <Notice tone="error">{error}</Notice>}
      {items && items.length === 0 && <p className="mt-3">No tickets {q ? 'match' : 'yet'}.</p>}
      {items && items.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
          {items.map((t) => (
            <li key={t.id} className="py-2">
              <Link to={`/tickets/${t.id}`} className="font-medium text-accent-700 underline dark:text-accent-300">
                {t.title}
              </Link>
              <span className="block text-sm text-slate-600 dark:text-slate-300">
                {TICKET_TYPE_LABELS[t.ticket_type] ?? t.ticket_type}
                {t.module ? ` · ${t.module}` : ''} · {t.status} · version {t.current_version_no} ·{' '}
                {formatDate(t.updated_at)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
