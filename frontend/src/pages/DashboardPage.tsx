import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import Button from '../components/Button'
import Card from '../components/Card'
import StatusBadge from '../components/StatusBadge'
import { api, ApiError, type AiStatus, type Backup, type Health, type Reviews, type TicketSummary } from '../lib/api'
import { dueText, formatDate, formatDay, TICKET_TYPE_LABELS } from '../lib/format'
import { usePageTitle } from './PageTitle'
import Loading from '../components/Loading'

const AI_LABEL: Record<AiStatus, { text: string; tone: 'good' | 'warn' | 'bad' | 'neutral' }> = {
  available: { text: 'Ready', tone: 'good' },
  model_missing: { text: 'Model not installed', tone: 'warn' },
  unavailable: { text: 'Not reachable', tone: 'bad' },
  disabled: { text: 'Turned off', tone: 'neutral' },
}

const QUICK = [
  { to: '/tickets', title: 'New ticket', text: 'Rough notes in, Jira-ready ticket out.' },
  { to: '/test-cases', title: 'Test cases', text: 'Draft cases from a requirement.' },
  { to: '/academy', title: 'Continue learning', text: 'Lessons, quizzes and reviews due.' },
  { to: '/toolbox', title: 'Toolbox', text: 'JSON, JWT, SQL, test data and more.' },
]

export default function DashboardPage() {
  usePageTitle('Dashboard')
  const [health, setHealth] = useState<Health | null>(null)
  const [healthError, setHealthError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const [lastBackup, setLastBackup] = useState<Backup | null | undefined>(undefined)
  const [recent, setRecent] = useState<TicketSummary[] | null>(null)
  const [reviews, setReviews] = useState<Reviews | null | undefined>(undefined)

  const check = useCallback(async () => {
    setChecking(true)
    try {
      setHealth(await api.health())
      setHealthError(null)
    } catch (e) {
      setHealthError((e as ApiError).message)
    } finally {
      setChecking(false)
    }
  }, [])

  useEffect(() => {
    void check()
    api
      .listBackups()
      .then((r) => setLastBackup(r.items[0] ?? null))
      .catch(() => setLastBackup(undefined))
    api
      .listTickets()
      .then((r) => setRecent(r.items.slice(0, 5)))
      .catch(() => setRecent(null))
    api
      .reviews()
      .then(setReviews)
      .catch(() => setReviews(null))
  }, [check])

  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm text-slate-600 dark:text-slate-300">{today}</p>
        <h1 className="mt-1">Dashboard</h1>
      </header>

      <nav aria-label="Quick start">
        <ul className="grid gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
          {QUICK.map((q) => (
            <li key={q.to} className="bg-white dark:bg-slate-900">
              <Link
                to={q.to}
                className="group block h-full px-5 py-4 no-underline hover:bg-slate-50 dark:hover:bg-slate-950"
              >
                <span className="flex items-baseline justify-between text-[0.9375rem] font-semibold text-slate-900 dark:text-slate-50">
                  {q.title}
                  <span aria-hidden="true" className="text-slate-400 transition-transform group-hover:translate-x-0.5">
                    →
                  </span>
                </span>
                <span className="mt-1 block text-sm text-slate-600 dark:text-slate-300">{q.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
        <Card title="Recent tickets">
          {recent === null && <p className="text-sm text-slate-600 dark:text-slate-300">Ticket list not loaded.</p>}
          {recent && recent.length === 0 && (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              No tickets yet. <Link to="/tickets" className="text-accent-700 underline dark:text-accent-300">Write the first one</Link>.
            </p>
          )}
          {recent && recent.length > 0 && (
            <ul className="-my-2 divide-y divide-slate-200 dark:divide-slate-800">
              {recent.map((t) => (
                <li key={t.id} className="flex items-baseline justify-between gap-4 py-2.5">
                  <Link to={`/tickets/${t.id}`} className="min-w-0 truncate text-slate-900 no-underline hover:underline dark:text-slate-50">
                    {t.title}
                  </Link>
                  <span className="shrink-0 text-xs text-slate-600 dark:text-slate-300">
                    {TICKET_TYPE_LABELS[t.ticket_type] ?? t.ticket_type} · {formatDate(t.updated_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <ReviewsCard reviews={reviews} />
        </div>
        <div className="space-y-6">
      <Card title="System status">
        <div aria-live="polite" aria-busy={checking}>
          {healthError && (
            <p role="alert" className="text-red-800 dark:text-red-200">
              {healthError}
            </p>
          )}
          {!health && !healthError && <Loading label="Checking…" lines={3} card={false} />}
          {health && (
            <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-3">
              <dt className="font-medium">Database</dt>
              <dd>
                {health.db.status === 'ok' ? (
                  <StatusBadge tone="good">OK</StatusBadge>
                ) : (
                  <StatusBadge tone="bad">Error</StatusBadge>
                )}
              </dd>
              <dt className="font-medium">Local AI</dt>
              <dd className="space-y-1">
                {health.ai ? (
                  <>
                    <StatusBadge tone={AI_LABEL[health.ai.status].tone}>{AI_LABEL[health.ai.status].text}</StatusBadge>
                    <p className="text-sm">
                      Model: <code>{health.ai.model}</code>
                    </p>
                    <p className="text-sm">{health.ai.message}</p>
                  </>
                ) : (
                  <StatusBadge tone="neutral">Unknown</StatusBadge>
                )}
              </dd>
              <dt className="font-medium">App version</dt>
              <dd>{health.app_version}</dd>
            </dl>
          )}
        </div>
        <Button className="mt-4" onClick={() => void check()} loading={checking}>
          {checking ? 'Checking…' : 'Check again'}
        </Button>
      </Card>

      <Card title="Backups">
        {lastBackup === undefined && <p>Backup list not loaded.</p>}
        {lastBackup === null && <p>No backups yet.</p>}
        {lastBackup && <p>Last backup: {formatDate(lastBackup.created_at)}</p>}
        <p className="mt-2">
          <Link to="/settings#backups" className="text-accent-700 underline dark:text-accent-300">
            Manage backups in Settings
          </Link>
        </p>
      </Card>

        </div>
      </div>

      <Card title="Waiting on you">
        <p>
          All sections are built. Still open: reviewing the draft lessons (each shows “draft, not reviewed”),
          testing the AI on your own computer, and setting up rootless Docker if you want the automation lab.
        </p>
      </Card>
    </div>
  )
}

/** Mastered lessons due for a short re-quiz (spaced review). */
function ReviewsCard({ reviews }: { reviews: Reviews | null | undefined }) {
  const muted = 'text-sm text-slate-600 dark:text-slate-300'
  const next = reviews?.upcoming[0]
  return (
    <Card title="Due for review">
      {reviews === undefined && <Loading label="Loading…" lines={2} card={false} />}
      {reviews === null && <p className={muted}>Review list not loaded.</p>}
      {reviews && reviews.scheduled_total === 0 && (
        <p className={muted}>
          Nothing yet. When you master a lesson, it comes back here for a short re-quiz after 3 days, then 10, 30 and
          every 90 days.
        </p>
      )}
      {reviews && reviews.scheduled_total > 0 && reviews.due.length === 0 && (
        <p className={muted}>
          All caught up.
          {next && (
            <>
              {' '}
              Next: <Link to={`/academy/${next.lesson_key}#quiz`}>{next.title}</Link> on {formatDay(next.due_on)}.
            </>
          )}
        </p>
      )}
      {reviews && reviews.due.length > 0 && (
        <ul className="-my-2 divide-y divide-slate-200 dark:divide-slate-800">
          {reviews.due.slice(0, 6).map((r) => (
            <li key={r.lesson_key} className="flex items-baseline justify-between gap-4 py-2.5">
              <Link
                to={`/academy/${r.lesson_key}#quiz`}
                className="min-w-0 truncate text-slate-900 no-underline hover:underline dark:text-slate-50"
              >
                {r.title}
              </Link>
              <span className="shrink-0 text-xs text-slate-600 dark:text-slate-300">{dueText(r.days_overdue)}</span>
            </li>
          ))}
        </ul>
      )}
      {reviews && reviews.due.length > 6 && <p className={`mt-3 ${muted}`}>And {reviews.due.length - 6} more.</p>}
    </Card>
  )
}
