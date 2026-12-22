import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import Button from '../../components/Button'
import Card from '../../components/Card'
import { SelectField, TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { ApiError, api, type KnowledgeAnswer, type KnowledgeItem, type KnowledgeKind, type ReferenceSummary } from '../../lib/api'
import { KINDS, KIND_LABEL, TEMPLATES } from '../../lib/knowledgeKinds'
import { formatDate } from '../../lib/format'
import { usePageTitle } from '../PageTitle'
import { useUnsavedChanges } from '../../lib/useUnsavedChanges'
import Highlight from '../../components/Highlight'

export default function KnowledgePage() {
  usePageTitle('Knowledge')
  const [items, setItems] = useState<KnowledgeItem[] | null>(null)
  const [modules, setModules] = useState<string[]>([])
  const [kind, setKind] = useState<KnowledgeKind | ''>('')
  const [module, setModule] = useState('')
  const [error, setError] = useState('')

  const load = () =>
    api.listKnowledge({ kind, module }).then(
      (r) => {
        setItems(r.items)
        setModules(r.modules)
      },
      (e: ApiError) => setError(e.message),
    )
  useEffect(() => {
    void load()
  }, [kind, module])

  const togglePin = async (k: KnowledgeItem) => {
    try {
      await api.pinKnowledge(k.id, !k.pinned)
      await load()
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  return (
    <div className="space-y-6">
      <h1>Knowledge</h1>
      <p className="text-slate-700 dark:text-slate-300">
        Your own notes and documents (PDF, text, Markdown), stored and searched on this computer only.
      </p>
      <AskCard />
      <div className="grid gap-6 lg:grid-cols-2">
        <NewNoteCard onSaved={load} />
        <UploadCard onSaved={load} />
      </div>
      <ReferenceCard />
      <Card title="Your items">
        <div className="mb-3 flex flex-wrap gap-3">
          <SelectField
            label="Show type"
            inline
            value={kind}
            onChange={(v) => setKind(v as KnowledgeKind | '')}
            options={[{ value: '', label: 'All types' }, ...KINDS.map((k) => ({ value: k.kind, label: k.label }))]}
          />
          <SelectField
            label="Show module"
            inline
            value={module}
            onChange={setModule}
            options={[{ value: '', label: 'All modules' }, ...modules.map((m) => ({ value: m, label: m }))]}
          />
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        {items && items.length === 0 && (
          <p>{kind || module ? 'Nothing matches these filters.' : 'Nothing yet. Add a note or upload a document.'}</p>
        )}
        {items && items.length > 0 && (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {items.map((k) => (
              <li key={k.id} className="flex items-start gap-3 py-2">
                <div className="min-w-0 flex-1">
                  {k.pinned && <span className="mr-2 text-xs font-semibold tracking-wide uppercase">Pinned</span>}
                  <Link to={`/knowledge/${k.id}`} className="font-medium text-accent-700 underline dark:text-accent-300">
                    {k.title}
                  </Link>
                  <span className="ml-2 text-sm text-slate-600 dark:text-slate-300">
                    {KIND_LABEL[k.kind]}
                    {k.module && ` · ${k.module}`} · {k.source_type === 'upload' ? 'document' : 'note'} · updated{' '}
                    {formatDate(k.updated_at)}
                  </span>
                  <p className="line-clamp-2 text-sm text-slate-700 dark:text-slate-300">{k.body}</p>
                </div>
                <Button
                  variant="secondary"
                  className="px-2 py-1"
                  aria-label={`${k.pinned ? 'Unpin' : 'Pin'} ${k.title}`}
                  onClick={() => void togglePin(k)}
                >
                  {k.pinned ? 'Unpin' : 'Pin'}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

function NewNoteCard({ onSaved }: { onSaved: () => void }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [kind, setKind] = useState<KnowledgeKind>('other')
  const [module, setModule] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  // An untouched starting outline is not "work" worth a leave warning.
  useUnsavedChanges(title.trim() !== '' || (body.trim() !== '' && !TEMPLATES.has(body)))

  const chooseKind = (next: KnowledgeKind) => {
    setKind(next)
    // Replace the outline only while the text is empty or still an untouched outline.
    if (!body.trim() || TEMPLATES.has(body)) setBody(KINDS.find((k) => k.kind === next)?.template ?? '')
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!title.trim()) {
      setError('Give the note a title.')
      return
    }
    const { matches } = await api.scanSensitive({ title, body }).catch(() => ({ matches: [] }))
    if (matches.length && !window.confirm(`This looks like it contains ${matches.map((m) => m.label).join(', ')}. Save anyway?`))
      return
    try {
      await api.createKnowledge({ title, body, kind, module })
      setTitle('')
      setBody('')
      setKind('other')
      setModule('')
      setMessage('Note saved.')
      onSaved()
    } catch (err) {
      setError((err as ApiError).message)
    }
  }

  return (
    <Card title="New note">
      <form onSubmit={(e) => void submit(e)} noValidate className="space-y-3">
        <TextField label="Title" value={title} onChange={setTitle} required error={error && !title.trim() ? error : undefined} />
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField
            label="Type"
            value={kind}
            onChange={(v) => chooseKind(v as KnowledgeKind)}
            options={KINDS.map((k) => ({ value: k.kind, label: k.label }))}
          />
          <TextField label="Module" value={module} onChange={setModule} placeholder="e.g. Claims" />
        </div>
        <TextField
          label="Text"
          value={body}
          onChange={setBody}
          multiline
          rows={8}
          help="Markdown works: ## headings, - lists, - [ ] checkboxes, | tables |."
        />
        {error && title.trim() && <Notice tone="error">{error}</Notice>}
        <div className="flex items-center gap-3">
          <Button type="submit">Save note</Button>
          <p role="status" className="text-sm">
            {message}
          </p>
        </div>
      </form>
    </Card>
  )
}

function UploadCard({ onSaved }: { onSaved: () => void }) {
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [kind, setKind] = useState<KnowledgeKind>('other')
  const [module, setModule] = useState('')

  const upload = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const k = await api.uploadKnowledge(file, file.name, kind, module)
      setMessage(
        k.extracted_chars
          ? `Added “${k.title}” (${k.extracted_chars.toLocaleString()} characters of text).`
          : `Added “${k.title}”, but no text could be read from it (a scanned PDF has no text layer).`,
      )
      onSaved()
    } catch (err) {
      setError((err as ApiError).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="Upload a document">
      <p className="mb-3 text-sm">PDF, TXT, Markdown, CSV or JSON, up to 10 MB. The text is extracted for search.</p>
      <div className="mb-3 grid gap-3 sm:grid-cols-2">
        <SelectField
          label="Document type"
          value={kind}
          onChange={(v) => setKind(v as KnowledgeKind)}
          options={KINDS.map((k) => ({ value: k.kind, label: k.label }))}
        />
        <TextField label="Document module" value={module} onChange={setModule} placeholder="e.g. Claims" />
      </div>
      <label className="block font-medium">
        Document
        <input
          type="file"
          accept=".pdf,.txt,.md,.csv,.json,application/pdf,text/plain,text/markdown"
          disabled={busy}
          className="mt-1 block"
          onChange={(e) => void upload(e.target.files?.[0])}
        />
      </label>
      <p role="status" className="mt-2 text-sm">
        {busy ? 'Uploading…' : message}
      </p>
      {error && <Notice tone="error">{error}</Notice>}
    </Card>
  )
}

function AskCard() {
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState<KnowledgeAnswer | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const ask = async (e: FormEvent) => {
    e.preventDefault()
    if (!question.trim()) return
    setBusy(true)
    setNote('')
    try {
      setAnswer(await api.askKnowledge(question))
    } catch (err) {
      const apiErr = err as ApiError
      const fb = (apiErr.body as { fallback?: KnowledgeAnswer } | null)?.fallback
      setAnswer(fb ?? null)
      setNote(`${apiErr.message} Showing matching sources instead.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="Ask your knowledge base">
      <form onSubmit={(e) => void ask(e)} className="space-y-3">
        <TextField label="Question" value={question} onChange={setQuestion} />
        <Button type="submit" loading={busy} disabled={!question.trim()}>
          {busy ? 'Searching…' : 'Ask'}
        </Button>
      </form>
      <div aria-live="polite" className="mt-3 space-y-3">
        {note && <Notice tone="warn">{note}</Notice>}
        {answer?.message && <Notice>{answer.message}</Notice>}
        {answer?.answer && (
          <div className="rounded border border-amber-300 p-3 dark:border-amber-700">
            <p className="text-sm font-semibold">AI answer — not reviewed{answer.unsure ? ' (the AI was unsure)' : ''}</p>
            <p className="whitespace-pre-wrap">{answer.answer}</p>
            {answer.dropped_citations && answer.dropped_citations.length > 0 && (
              <p className="mt-1 text-sm">
                Removed sources the AI made up: {answer.dropped_citations.join(', ')}. Treat this answer with extra care.
              </p>
            )}
          </div>
        )}
        {answer && answer.sources.length > 0 && (
          <div>
            <p className="font-medium">Sources</p>
            <ul className="space-y-1">
              {answer.sources.map((s) => (
                <li key={s.label}>
                  <span className="font-mono">[{s.label}]</span>{' '}
                  <Link to={`/knowledge/${s.id}`} className="text-accent-700 underline dark:text-accent-300">
                    {s.title}
                  </Link>
                  {answer.citations?.includes(s.label) && <span className="ml-1 text-sm">(cited)</span>}
                  <div className="text-sm text-slate-700 dark:text-slate-300"><Highlight text={s.snippet} /></div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  )
}

function ReferenceCard() {
  const [items, setItems] = useState<ReferenceSummary[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api.listReference().then(
      (r) => setItems(r.items),
      (e: ApiError) => setError(e.message),
    )
  }, [])
  const groups = [...new Set((items ?? []).map((i) => i.group))]
  return (
    <Card title="QA checklists and templates">
      <p className="mb-3 text-sm">
        Built in, for everyday QA work. They are drafts the owner has not reviewed yet: adapt them to your team. Save a copy
        to your notes to change one.
      </p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        {groups.map((g) => (
          <div key={g}>
            <h3 className="mb-1 text-sm font-semibold">{g}</h3>
            <ul className="space-y-2">
              {items!
                .filter((i) => i.group === g)
                .map((i) => (
                  <li key={i.key}>
                    <Link to={`/knowledge/reference/${i.key}`} className="font-medium text-accent-700 underline dark:text-accent-300">
                      {i.title}
                    </Link>
                    <p className="text-sm text-slate-700 dark:text-slate-300">{i.summary}</p>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  )
}
