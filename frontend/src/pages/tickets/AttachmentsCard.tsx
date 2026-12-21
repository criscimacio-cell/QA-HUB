import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import Button from '../../components/Button'
import Card from '../../components/Card'
import Notice from '../../components/Notice'
import { ApiError, api, type Attachment, type FileAnalysis } from '../../lib/api'
import { copyText, formatBytes } from '../../lib/format'

/**
 * Files attached to a ticket, with an optional AI description (AC24). The description is shown
 * as a suggestion only; it is never added to the ticket unless the user copies it in.
 */
export default function AttachmentsCard({ ticketId }: { ticketId: string }) {
  const [items, setItems] = useState<Attachment[]>([])
  const [redacted, setRedacted] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [analysis, setAnalysis] = useState<Record<string, FileAnalysis | string>>({})

  const load = useCallback(
    () =>
      api.listAttachments('ticket', ticketId).then(
        (r) => setItems(r.items),
        (e: ApiError) => setError(e.message),
      ),
    [ticketId],
  )
  useEffect(() => {
    void load()
  }, [load])

  const upload = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      await api.uploadAttachment('ticket', ticketId, file, file.name, redacted)
      await load()
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setBusy(false)
    }
  }

  const analyze = async (a: Attachment) => {
    setAnalysis((m) => ({ ...m, [a.id]: 'Asking the local AI…' }))
    try {
      const r = await api.analyzeAttachment(a.id)
      setAnalysis((m) => ({ ...m, [a.id]: r }))
    } catch (e) {
      setAnalysis((m) => ({ ...m, [a.id]: `${(e as ApiError).message} Describe the file in your own words instead.` }))
    }
  }

  const remove = async (a: Attachment) => {
    if (!window.confirm(`Remove ${a.name}?`)) return
    await api.deleteAttachment(a.id)
    await load()
  }

  return (
    <Card title="Attachments">
      <p className="mb-2 text-sm">
        Screenshots (PNG, JPEG, WebP), PDFs and text files up to 10 MB. Redact personal data first: use the{' '}
        <Link to="/toolbox?tool=redact" className="text-accent-700 underline dark:text-accent-300">
          Screenshot editor
        </Link>{' '}
        (redact, arrows, text, steps).
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={redacted} onChange={(e) => setRedacted(e.target.checked)} />I have checked and redacted
        this file
      </label>
      <label className="mt-2 block font-medium">
        Add a file
        <input type="file" disabled={busy} className="mt-1 block" onChange={(e) => void upload(e.target.files?.[0])} />
      </label>
      {error && <Notice tone="error">{error}</Notice>}
      {items.length > 0 && (
        <ul className="mt-3 space-y-3">
          {items.map((a) => {
            const r = analysis[a.id]
            return (
              <li key={a.id} className="rounded border border-slate-200 p-3 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-3">
                  <a href={api.attachmentUrl(a.id)} className="font-medium text-accent-700 underline dark:text-accent-300">
                    {a.name}
                  </a>
                  <span className="text-sm">
                    {formatBytes(a.size_bytes)}
                    {a.redacted ? ' · marked redacted' : ' · not marked redacted'}
                  </span>
                  <Button variant="secondary" className="px-2 py-1" onClick={() => void analyze(a)} aria-label={`Describe with AI: ${a.name}`}>
                    Describe with AI
                  </Button>
                  <Button variant="secondary" className="px-2 py-1" onClick={() => void remove(a)} aria-label={`Remove ${a.name}`}>
                    Remove
                  </Button>
                </div>
                <div aria-live="polite">
                  {typeof r === 'string' && <p className="mt-2 text-sm">{r}</p>}
                  {r && typeof r !== 'string' && <AnalysisView result={r} />}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

function AnalysisView({ result }: { result: FileAnalysis }) {
  const text = [result.possible_issue, ...result.observations].filter(Boolean).join('\n')
  const [copied, setCopied] = useState(false)
  return (
    <div className="mt-2 space-y-2 rounded border border-amber-300 p-3 text-sm dark:border-amber-700">
      <p className="font-semibold">{result.label}</p>
      {result.sensitive_warnings.length > 0 && (
        <Notice tone="warn">The file seems to contain: {result.sensitive_warnings.join(', ')}. Redact it before sharing.</Notice>
      )}
      {result.possible_issue && (
        <p>
          <strong>Possible issue:</strong> {result.possible_issue}
        </p>
      )}
      {result.observations.length > 0 && (
        <ul className="list-disc pl-5">
          {result.observations.map((o, i) => (
            <li key={i}>{o}</li>
          ))}
        </ul>
      )}
      {result.visible_text && (
        <details>
          <summary className="cursor-pointer">Text the AI read</summary>
          <pre className="whitespace-pre-wrap">{result.visible_text}</pre>
        </details>
      )}
      {text && (
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            className="px-2 py-1"
            onClick={async () => {
              await copyText(text)
              setCopied(true)
            }}
          >
            Copy to use in ticket
          </Button>
          <span role="status">{copied ? 'Copied. Check it, then paste it into Edit.' : ''}</span>
        </div>
      )}
    </div>
  )
}
