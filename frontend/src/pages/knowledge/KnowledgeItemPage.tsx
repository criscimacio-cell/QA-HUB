import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import Button, { LinkButton } from '../../components/Button'
import MarkdownView from '../../components/MarkdownView'
import { SelectField, TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { ApiError, api, type KnowledgeItem, type KnowledgeKind } from '../../lib/api'
import { KINDS, KIND_LABEL } from '../../lib/knowledgeKinds'
import { formatBytes, formatDate } from '../../lib/format'
import { usePageTitle } from '../PageTitle'
import { useUnsavedChanges } from '../../lib/useUnsavedChanges'
import Loading from '../../components/Loading'

export default function KnowledgeItemPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [item, setItem] = useState<KnowledgeItem | null>(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [kind, setKind] = useState<KnowledgeKind>('other')
  const [module, setModule] = useState('')
  const [preview, setPreview] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const { allowNavigation } = useUnsavedChanges(
    !!item && (title !== item.title || body !== item.body || kind !== item.kind || module !== item.module),
  )
  usePageTitle(item?.title ?? 'Knowledge item')

  useEffect(() => {
    api.getKnowledge(id).then(
      (k) => {
        setItem(k)
        setTitle(k.title)
        setBody(k.body)
        setKind(k.kind)
        setModule(k.module)
      },
      (e: ApiError) => setError(e.message),
    )
  }, [id])

  if (error && !item)
    return (
      <div className="space-y-3">
        <Notice tone="error">{error}</Notice>
        <Link to="/knowledge" className="text-accent-700 underline dark:text-accent-300">
          Back to Knowledge
        </Link>
      </div>
    )
  if (!item) return <Loading label="Loading…" lines={6} />

  const save = async () => {
    setError('')
    try {
      setItem(await api.updateKnowledge(id, { title, body, kind, module, pinned: item.pinned }))
      setMessage('Saved.')
    } catch (e) {
      setError((e as ApiError).message)
    }
  }
  const remove = async () => {
    if (!window.confirm(`Delete “${item.title}”${item.attachment ? ' and its file' : ''}?`)) return
    await api.deleteKnowledge(id)
    allowNavigation()
    navigate('/knowledge')
  }

  return (
    <div className="space-y-4">
      <Link to="/knowledge" className="text-accent-700 underline dark:text-accent-300">
        ← Knowledge
      </Link>
      <h1>{item.title}</h1>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        {KIND_LABEL[item.kind]}
        {item.module && ` · ${item.module}`} · {item.source_type === 'upload' ? 'uploaded document' : 'note'} · updated{' '}
        {formatDate(item.updated_at)}
        {item.pinned && ' · pinned'}
      </p>
      {item.attachment && (
        <div className="flex items-center gap-3">
          <LinkButton href={api.attachmentUrl(item.attachment.id)}>{`Download original (${formatBytes(item.attachment.size_bytes)})`}</LinkButton>
          <span className="text-sm">The text below was extracted from it; editing it does not change the file.</span>
        </div>
      )}
      <TextField label="Title" value={title} onChange={setTitle} />
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          label="Type"
          value={kind}
          onChange={(v) => setKind(v as KnowledgeKind)}
          options={KINDS.map((k) => ({ value: k.kind, label: k.label }))}
        />
        <TextField label="Module" value={module} onChange={setModule} placeholder="e.g. Claims" />
      </div>
      <div className="flex gap-2" role="group" aria-label="View">
        <Button variant="secondary" className="px-2 py-1" aria-pressed={!preview} onClick={() => setPreview(false)}>
          Edit text
        </Button>
        <Button variant="secondary" className="px-2 py-1" aria-pressed={preview} onClick={() => setPreview(true)}>
          Formatted view
        </Button>
      </div>
      {preview ? (
        <div className="lesson-body rounded-md border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          {body ? <MarkdownView body={body} onChange={setBody} /> : <p>Nothing written yet.</p>}
        </div>
      ) : (
        <TextField label="Text" value={body} onChange={setBody} multiline rows={16} />
      )}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex items-center gap-3">
        <Button onClick={() => void save()}>Save changes</Button>
        <Button variant="danger" onClick={() => void remove()}>
          Delete
        </Button>
        <p role="status" className="text-sm">
          {message}
        </p>
      </div>
    </div>
  )
}
