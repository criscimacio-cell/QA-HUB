import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import Button from '../../components/Button'
import MarkdownView from '../../components/MarkdownView'
import Notice from '../../components/Notice'
import { ApiError, api, type ReferenceDoc } from '../../lib/api'
import { copyText } from '../../lib/format'
import { usePageTitle } from '../PageTitle'
import Loading from '../../components/Loading'

/** A built-in checklist or template. Read-only: "Save a copy" makes an editable note. */
export default function ReferencePage() {
  const { key = '' } = useParams()
  const navigate = useNavigate()
  const [doc, setDoc] = useState<ReferenceDoc | null>(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [body, setBody] = useState('')
  usePageTitle(doc?.title ?? 'Checklist')

  useEffect(() => {
    api.getReference(key).then(
      (d) => {
        setDoc(d)
        setBody(d.body)
      },
      (e: ApiError) => setError(e.message),
    )
  }, [key])
  const ticked = (body.match(/^\s*[-*+]\s+\[[xX]\]/gm) ?? []).length
  const total = (body.match(/^\s*[-*+]\s+\[[ xX]\]/gm) ?? []).length

  if (error && !doc)
    return (
      <div className="space-y-3">
        <Notice tone="error">{error}</Notice>
        <Link to="/knowledge" className="text-accent-700 underline dark:text-accent-300">
          Back to Knowledge
        </Link>
      </div>
    )
  if (!doc) return <Loading label="Loading…" lines={6} />

  const saveCopy = async () => {
    try {
      const k = await api.createKnowledge({
        title: doc.title,
        body,
        kind: doc.group === 'Checklists' ? 'checklist' : 'how_to',
      })
      navigate(`/knowledge/${k.id}`)
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  return (
    <div className="space-y-4">
      <Link to="/knowledge" className="text-accent-700 underline dark:text-accent-300">
        ← Knowledge
      </Link>
      <h1>{doc.title}</h1>
      <p className="text-slate-700 dark:text-slate-300">{doc.summary}</p>
      {!doc.reviewed && (
        <Notice tone="warn" title="Draft, not reviewed">
          The owner has not reviewed this checklist yet. Adapt it to your team's process before relying on it.
        </Notice>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={async () => {
            await copyText(body)
            setCopied(true)
          }}
        >
          {copied ? 'Copied' : 'Copy as Markdown'}
        </Button>
        <Button onClick={() => void saveCopy()}>Save a copy to my notes</Button>
        {ticked > 0 && (
          <Button variant="secondary" onClick={() => setBody(doc.body)}>
            Clear ticks
          </Button>
        )}
      </div>
      {total > 0 && (
        <p role="status" className="text-sm">
          {ticked} of {total} ticked. Ticks are kept when you copy or save a copy; they are not stored here.
        </p>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="lesson-body">
        <MarkdownView body={body} onChange={setBody} />
      </div>
    </div>
  )
}
