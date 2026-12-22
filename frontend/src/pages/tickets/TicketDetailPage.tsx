import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import Button, { LinkButton } from '../../components/Button'
import Card from '../../components/Card'
import { SelectField } from '../../components/Field'
import Notice from '../../components/Notice'
import {
  api,
  ApiError,
  type Detail,
  type RenderFormat,
  type SensitiveMatch,
  type Template,
  type Ticket,
  type TicketVersion,
} from '../../lib/api'
import { copyText, formatDate, SEVERITY_LABELS, TICKET_TYPE_LABELS } from '../../lib/format'
import { usePageTitle } from '../PageTitle'
import AttachmentsCard from './AttachmentsCard'
import TicketCheckPanel from './TicketCheckPanel'
import { cleanBody, FieldsEditor, SensitiveWarning, sensitiveMatches } from './TicketEditor'
import { useUnsavedChanges } from '../../lib/useUnsavedChanges'
import Loading from '../../components/Loading'

const FORMATS: { value: RenderFormat; label: string }[] = [
  { value: 'plain', label: 'Plain text' },
  { value: 'markdown', label: 'Jira Cloud (Markdown)' },
  { value: 'wiki', label: 'Jira Server / Data Center (wiki markup)' },
]

export default function TicketDetailPage() {
  const { id = '' } = useParams()
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [template, setTemplate] = useState<Template | null>(null)
  const [error, setError] = useState('')
  usePageTitle(ticket ? ticket.title : 'Ticket')

  const load = useCallback(async () => {
    try {
      const t = await api.getTicket(id)
      setTicket(t)
      const all = await api.listTemplates()
      // A deleted custom template is not listed; fall back to the fields the version has.
      setTemplate(
        all.items.find((x) => x.id === t.template_id) ?? {
          id: t.template_id,
          name: 'Deleted template',
          ticket_type: t.ticket_type,
          is_builtin: false,
          updated_at: '',
          fields: Object.keys(t.current.body).map((k) => ({
            key: k,
            label: k,
            required: false,
            help: '',
            multiline: true,
          })),
        },
      )
    } catch (e) {
      setError((e as ApiError).message)
    }
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  if (error) {
    return (
      <div className="max-w-3xl space-y-4">
        <h1>Ticket</h1>
        <Notice tone="error">{error}</Notice>
        <Link to="/tickets" className="underline">
          Back to Tickets
        </Link>
      </div>
    )
  }
  if (!ticket || !template) return <Loading label="Loading ticket…" lines={6} />

  return (
    <div className="space-y-6">
      <p>
        <Link to="/tickets" className="text-accent-700 underline dark:text-accent-300">
          ← All tickets
        </Link>
      </p>
      <h1>{ticket.title}</h1>
      <p className="text-slate-700 dark:text-slate-200">
        {TICKET_TYPE_LABELS[ticket.ticket_type] ?? ticket.ticket_type} · version {ticket.current.version_no} · saved{' '}
        {formatDate(ticket.updated_at)}
        {ticket.severity_suggested && ` · suggested severity ${SEVERITY_LABELS[ticket.severity_suggested]} (not confirmed)`}
      </p>
      {/* Wide screens: the ticket text and the editing side by side; history and admin below. */}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Output ticket={ticket} />
        <Edit ticket={ticket} template={template} onSaved={setTicket} />
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <AttachmentsCard ticketId={ticket.id} />
        <Versions ticket={ticket} onRestored={setTicket} />
      </div>
      <Manage ticket={ticket} onChanged={setTicket} />
    </div>
  )
}

function Output({ ticket }: { ticket: Ticket }) {
  const [format, setFormat] = useState<RenderFormat>('plain')
  const [detail, setDetail] = useState<Detail>('detailed')
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    api
      .renderTicket(ticket.id, format, detail)
      .then((r) => setText(r.text))
      .catch((e: ApiError) => setText(`Could not render: ${e.message}`))
  }, [ticket, format, detail])

  async function copy() {
    try {
      await copyText(text)
      setMessage('Copied.')
    } catch {
      setMessage('Copy failed. Select the text and copy it by hand.')
    }
  }

  return (
    <Card title="Copy or export">
      <div className="flex flex-wrap gap-4">
        <SelectField label="Format" value={format} onChange={(v) => setFormat(v as RenderFormat)} options={FORMATS} />
        <SelectField
          label="Detail"
          value={detail}
          onChange={(v) => setDetail(v as Detail)}
          options={[
            { value: 'detailed', label: 'Detailed (all fields)' },
            { value: 'concise', label: 'Concise (skip Not provided)' },
          ]}
        />
      </div>
      <pre
        aria-label="Ticket text"
        tabIndex={0}
        className="mt-3 max-h-[60vh] overflow-auto whitespace-pre-wrap rounded border border-slate-300 bg-slate-50 p-3 text-sm dark:border-slate-700 dark:bg-slate-950"
      >
        {text}
      </pre>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button onClick={() => void copy()}>Copy</Button>
        <LinkButton href={api.ticketExportUrl(ticket.id, 'pdf')}>Download PDF</LinkButton>
        <LinkButton href={api.ticketExportUrl(ticket.id, 'md')}>Download Markdown</LinkButton>
        <LinkButton href={api.ticketExportUrl(ticket.id, 'txt')}>Download text</LinkButton>
        <span role="status" className="text-sm">
          {message}
        </span>
      </div>
    </Card>
  )
}

function Edit({ ticket, template, onSaved }: { ticket: Ticket; template: Template; onSaved: (t: Ticket) => void }) {
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState(ticket.current.body)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sensitive, setSensitive] = useState<SensitiveMatch[] | null>(null)

  useEffect(() => setValues(ticket.current.body), [ticket])
  useUnsavedChanges(open && JSON.stringify(cleanBody(values)) !== JSON.stringify(cleanBody(ticket.current.body)))

  async function save(acknowledge = false) {
    setBusy(true)
    setError('')
    try {
      if (!acknowledge) {
        const { matches } = await api.scanSensitive(cleanBody(values))
        if (matches.length) {
          setSensitive(matches)
          return
        }
      }
      const t = await api.addTicketVersion(ticket.id, {
        body: cleanBody(values),
        source: 'manual',
        acknowledge_sensitive: acknowledge,
      })
      setSensitive(null)
      setOpen(false)
      onSaved(t)
    } catch (e) {
      const err = e as ApiError
      const m = sensitiveMatches(err)
      if (m) setSensitive(m)
      else setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="Edit and self-check">
      {!open ? (
        <div className="space-y-6">
          <Button variant="secondary" onClick={() => setOpen(true)}>
            Edit fields (saves a new version)
          </Button>
          <TicketCheckPanel
            templateId={ticket.template_id}
            body={cleanBody(ticket.current.body)}
            fields={template.fields}
          />
        </div>
      ) : (
        <div className="space-y-4">
          <FieldsEditor
            fields={template.fields}
            values={values}
            onChange={(k, v) => setValues((o) => ({ ...o, [k]: v }))}
            missing={ticket.current.missing_fields}
          />
          <TicketCheckPanel templateId={ticket.template_id} body={cleanBody(values)} fields={template.fields} />
          {error && <Notice tone="error">{error}</Notice>}
          {sensitive ? (
            <SensitiveWarning
              matches={sensitive}
              busy={busy}
              onConfirm={() => void save(true)}
              onCancel={() => setSensitive(null)}
            />
          ) : (
            <div className="flex gap-2">
              <Button onClick={() => void save()} loading={busy}>
                {busy ? 'Saving…' : 'Save new version'}
              </Button>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}

function Versions({ ticket, onRestored }: { ticket: Ticket; onRestored: (t: Ticket) => void }) {
  const [shown, setShown] = useState<TicketVersion | null>(null)
  const [error, setError] = useState('')

  async function view(n: number) {
    try {
      setShown(await api.getTicketVersion(ticket.id, n))
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  async function restore(v: TicketVersion) {
    try {
      // History is append-only: restoring adds a new version with the old text.
      onRestored(
        await api.addTicketVersion(ticket.id, { body: v.body, source: 'manual', acknowledge_sensitive: true }),
      )
      setShown(null)
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  return (
    <Card title="Version history">
      <p className="mb-2 text-sm">Every save adds a version. Old versions are never changed.</p>
      <ul className="divide-y divide-slate-200 dark:divide-slate-800">
        {ticket.versions.map((v) => (
          <li key={v.version_no} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              Version {v.version_no} · {v.source}
              {v.ai_model ? ` (${v.ai_model})` : ''} · {formatDate(v.created_at)}
              {v.version_no === ticket.current.version_no ? ' · current' : ''}
            </span>
            <Button variant="secondary" onClick={() => void view(v.version_no)}>
              View version {v.version_no}
            </Button>
          </li>
        ))}
      </ul>
      {error && <Notice tone="error">{error}</Notice>}
      {shown && (
        <div className="mt-3 space-y-2 rounded border border-slate-300 p-3 dark:border-slate-700">
          <h3 className="font-semibold">Version {shown.version_no}</h3>
          <dl className="space-y-1 text-sm">
            {Object.entries(shown.body).map(([k, v]) => (
              <div key={k}>
                <dt className="font-medium">{k}</dt>
                <dd className="whitespace-pre-wrap">{v}</dd>
              </div>
            ))}
          </dl>
          {shown.version_no !== ticket.current.version_no && (
            <Button onClick={() => void restore(shown)}>Restore as new version</Button>
          )}
        </div>
      )}
    </Card>
  )
}

function Manage({ ticket, onChanged }: { ticket: Ticket; onChanged: (t: Ticket) => void }) {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)

  async function setStatus(s: string) {
    try {
      onChanged(await api.setTicketStatus(ticket.id, s as Ticket['status']))
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  async function remove() {
    try {
      await api.deleteTicket(ticket.id)
      navigate('/tickets')
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  return (
    <Card title="Status">
      <div className="flex flex-wrap items-end gap-4">
        <SelectField
          label="Ticket status"
          value={ticket.status}
          onChange={(v) => void setStatus(v)}
          options={[
            { value: 'draft', label: 'Draft' },
            { value: 'final', label: 'Final' },
            { value: 'archived', label: 'Archived' },
          ]}
        />
        {!confirm ? (
          <Button variant="danger" onClick={() => setConfirm(true)}>
            Delete ticket
          </Button>
        ) : (
          <span className="flex items-center gap-2">
            Delete this ticket?
            <Button variant="danger" onClick={() => void remove()}>
              Yes, delete
            </Button>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              Keep it
            </Button>
          </span>
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </Card>
  )
}
