import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import Button from '../../components/Button'
import Card from '../../components/Card'
import { TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { api, ApiError, type FieldDef, type Template } from '../../lib/api'
import { TICKET_TYPE_LABELS } from '../../lib/format'
import { usePageTitle } from '../PageTitle'

const KEY_PATTERN = /^[a-z][a-z0-9_]{0,49}$/

export default function TemplatesPage() {
  usePageTitle('Ticket templates')
  const [templates, setTemplates] = useState<Template[]>([])
  const [editing, setEditing] = useState<Template | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function load() {
    try {
      setTemplates((await api.listTemplates()).items)
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function copy(t: Template) {
    setError('')
    try {
      const created = await api.createTemplate({ name: `${t.name} (my copy)`, ticket_type: t.ticket_type, fields: t.fields })
      await load()
      setEditing(created)
      setMessage(`Copied "${t.name}". Edit your copy below.`)
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  async function remove(t: Template) {
    setError('')
    try {
      await api.deleteTemplate(t.id)
      if (editing?.id === t.id) setEditing(null)
      await load()
      setMessage(`Deleted "${t.name}". Tickets made with it keep their text.`)
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <p>
        <Link to="/tickets" className="text-accent-700 underline dark:text-accent-300">
          ← Tickets
        </Link>
      </p>
      <h1 className="text-2xl font-semibold">Ticket templates</h1>
      <p>Built-in templates cannot be changed. Copy one to make your own version.</p>
      <p role="status">{message}</p>
      {error && <Notice tone="error">{error}</Notice>}
      <Card title="Templates">
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {templates.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                <strong>{t.name}</strong> · {TICKET_TYPE_LABELS[t.ticket_type] ?? t.ticket_type} · {t.fields.length}{' '}
                fields{t.is_builtin ? ' · built-in' : ''}
              </span>
              <span className="flex gap-2">
                <Button variant="secondary" onClick={() => void copy(t)} aria-label={`Copy ${t.name}`}>
                  Copy
                </Button>
                {!t.is_builtin && (
                  <>
                    <Button variant="secondary" onClick={() => setEditing(t)} aria-label={`Edit ${t.name}`}>
                      Edit
                    </Button>
                    <Button variant="danger" onClick={() => void remove(t)} aria-label={`Delete ${t.name}`}>
                      Delete
                    </Button>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      {editing && (
        <TemplateForm
          key={editing.id}
          template={editing}
          onSaved={async (t) => {
            setEditing(t)
            await load()
            setMessage(`Saved "${t.name}".`)
          }}
        />
      )}
    </div>
  )
}

function TemplateForm({ template, onSaved }: { template: Template; onSaved: (t: Template) => Promise<void> }) {
  const [name, setName] = useState(template.name)
  const [fields, setFields] = useState<FieldDef[]>(template.fields)
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  function update(i: number, patch: Partial<FieldDef>) {
    setFields((fs) => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)))
  }

  function move(i: number, d: -1 | 1) {
    setFields((fs) => {
      const j = i + d
      if (j < 0 || j >= fs.length) return fs
      const copy = [...fs]
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
      return copy
    })
  }

  function validate(): string[] {
    const e: string[] = []
    if (!name.trim()) e.push('Give the template a name.')
    if (!fields.length) e.push('Keep at least one field.')
    const keys = fields.map((f) => f.key)
    fields.forEach((f, i) => {
      if (!KEY_PATTERN.test(f.key)) e.push(`Field ${i + 1}: the key must be lower-case letters, digits or _.`)
      if (!f.label.trim()) e.push(`Field ${i + 1}: give it a label.`)
    })
    if (new Set(keys).size !== keys.length) e.push('Two fields have the same key.')
    return e
  }

  async function save() {
    const e = validate()
    setErrors(e)
    if (e.length) return
    setBusy(true)
    try {
      await onSaved(await api.updateTemplate(template.id, { name: name.trim(), ticket_type: template.ticket_type, fields }))
    } catch (err) {
      const apiErr = err as ApiError
      setErrors([apiErr.message, ...apiErr.details.map((d) => `${d.field ?? ''} ${d.issue}`)])
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title={`Edit template: ${template.name}`}>
      <div className="space-y-4">
        <TextField label="Template name" value={name} onChange={setName} required />
        {fields.map((f, i) => (
          <fieldset key={i} className="space-y-2 rounded border border-slate-300 p-3 dark:border-slate-700">
            <legend className="px-1 font-medium">Field {i + 1}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <TextField label="Label" value={f.label} onChange={(v) => update(i, { label: v })} />
              <TextField label="Key" value={f.key} onChange={(v) => update(i, { key: v })} help="Lower-case, e.g. module" />
            </div>
            <TextField label="Help text" value={f.help} onChange={(v) => update(i, { help: v })} />
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={f.required} onChange={(e) => update(i, { required: e.target.checked })} />
                Required
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={f.multiline} onChange={(e) => update(i, { multiline: e.target.checked })} />
                Several lines
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => move(i, -1)} disabled={i === 0}>
                Move up
              </Button>
              <Button variant="secondary" onClick={() => move(i, 1)} disabled={i === fields.length - 1}>
                Move down
              </Button>
              <Button variant="danger" onClick={() => setFields((fs) => fs.filter((_, j) => j !== i))}>
                Remove field {i + 1}
              </Button>
            </div>
          </fieldset>
        ))}
        <Button
          variant="secondary"
          onClick={() =>
            setFields((fs) => [...fs, { key: `field_${fs.length + 1}`, label: 'New field', required: false, help: '', multiline: true }])
          }
        >
          Add field
        </Button>
        {errors.length > 0 && (
          <Notice tone="error" title="Not saved">
            <ul className="list-disc pl-6">
              {errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </Notice>
        )}
        <Button onClick={() => void save()} disabled={busy}>
          {busy ? 'Saving…' : 'Save template'}
        </Button>
      </div>
    </Card>
  )
}
