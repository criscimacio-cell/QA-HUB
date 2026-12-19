import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import Button, { LinkButton } from '../../components/Button'
import { TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { ApiError, api, type KnowledgeItem } from '../../lib/api'
import { formatBytes, formatDate } from '../../lib/format'
import { usePageTitle } from '../PageTitle'
import { useUnsavedChanges } from '../../lib/useUnsavedChanges'

export default function KnowledgeItemPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [item, setItem] = useState<KnowledgeItem | null>(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const { allowNavigation } = useUnsavedChanges(!!item && (title !== item.title || body !== item.body))
  usePageTitle(item?.title ?? 'Knowledge item')

  useEffect(() => {
    api.getKnowledge(id).then(
      (k) => {
        setItem(k)
        setTitle(k.title)
        setBody(k.body)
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
  if (!item) return <p>Loading…</p>

  const save = async () => {
    setError('')
    try {
      setItem(await api.updateKnowledge(id, { title, body }))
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
        {item.source_type === 'upload' ? 'Uploaded document' : 'Note'} · updated {formatDate(item.updated_at)}
      </p>
      {item.attachment && (
        <div className="flex items-center gap-3">
          <LinkButton href={api.attachmentUrl(item.attachment.id)}>{`Download original (${formatBytes(item.attachment.size_bytes)})`}</LinkButton>
          <span className="text-sm">The text below was extracted from it; editing it does not change the file.</span>
        </div>
      )}
      <TextField label="Title" value={title} onChange={setTitle} />
      <TextField label="Text" value={body} onChange={setBody} multiline rows={16} />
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
