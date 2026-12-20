import { useState } from 'react'
import { Link } from 'react-router'
import Button from '../../components/Button'
import Notice from '../../components/Notice'
import StatusBadge from '../../components/StatusBadge'
import { api, ApiError, type FieldDef, type TicketCheck, type TicketCheckResult } from '../../lib/api'

const LEVEL = {
  fix: { label: 'Fix', tone: 'bad' },
  tip: { label: 'Tip', tone: 'warn' },
  good: { label: 'Good', tone: 'good' },
} as const

/**
 * Rule-based self-check of a ticket against the Academy's ticket-writing lessons. No AI: the same
 * text always gets the same result. `confirmed` is given for unsaved drafts (see /tickets/check).
 */
export default function TicketCheckPanel({
  templateId,
  body,
  fields,
  confirmed,
}: {
  templateId: string
  body: Record<string, string>
  fields: FieldDef[]
  confirmed?: string[]
}) {
  const [result, setResult] = useState<TicketCheckResult | null>(null)
  const [checkedBody, setCheckedBody] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const current = JSON.stringify([templateId, body, confirmed ?? null])
  const stale = result !== null && checkedBody !== current
  const labels = Object.fromEntries(fields.map((f) => [f.key, f.label]))

  async function run() {
    setBusy(true)
    setError('')
    try {
      setResult(await api.checkTicket(templateId, body, confirmed))
      setCheckedBody(current)
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setBusy(false)
    }
  }

  const todo = result?.checks.filter((c) => c.level !== 'good') ?? []
  const good = result?.checks.filter((c) => c.level === 'good') ?? []

  return (
    <section aria-labelledby="self-check-heading" className="space-y-3">
      <h3 id="self-check-heading" className="text-[0.9375rem] font-semibold">
        Self-check
      </h3>
      <p className="text-sm">
        Checks the wording against what the Academy teaches about good tickets. It cannot tell whether the facts are
        right.
      </p>
      <Button variant="secondary" onClick={() => void run()} disabled={busy}>
        {busy ? 'Checking…' : result ? 'Check again' : 'Check my ticket'}
      </Button>
      {error && <Notice tone="error">{error}</Notice>}
      <div role="status" aria-live="polite">
        {result && (
          <p className="text-sm font-medium">
            {result.counts.fix} to fix · {result.counts.tip} {result.counts.tip === 1 ? 'tip' : 'tips'} ·{' '}
            {result.counts.good} done well
            {stale && <span className="font-normal"> (you have edited since this check)</span>}
          </p>
        )}
      </div>
      {result && todo.length > 0 && (
        <ul className="space-y-2">
          {todo.map((c) => (
            <CheckRow key={c.id} c={c} fieldLabel={c.field ? labels[c.field] : undefined} />
          ))}
        </ul>
      )}
      {result && todo.length === 0 && <p className="text-sm">Nothing to fix or improve by these rules.</p>}
      {good.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer">Done well ({good.length})</summary>
          <ul className="mt-2 space-y-2">
            {good.map((c) => (
              <CheckRow key={c.id} c={c} />
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

function CheckRow({ c, fieldLabel }: { c: TicketCheck; fieldLabel?: string }) {
  const lvl = LEVEL[c.level]
  return (
    <li className="flex items-start gap-3 text-sm">
      <span className="w-12 shrink-0 pt-0.5">
        <StatusBadge tone={lvl.tone}>{lvl.label}</StatusBadge>
      </span>
      <span>
        {fieldLabel && <strong>{fieldLabel}: </strong>}
        {c.message}
        {c.lesson_key && c.lesson_title && (
          <>
            {' '}
            {/* New tab, so reading the lesson never costs the unsaved ticket. */}
            <Link to={`/academy/${c.lesson_key}`} target="_blank" rel="noopener" className="underline">
              Lesson: {c.lesson_title}
              <span className="sr-only"> (opens in a new tab)</span>
            </Link>
          </>
        )}
      </span>
    </li>
  )
}
