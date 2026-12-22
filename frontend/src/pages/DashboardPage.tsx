import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, BookOpenCheck, Clock, Cloud, CloudOff, ClipboardList, FilePen, ListChecks, RefreshCw, SquareTerminal } from 'lucide-react'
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
  { to: '/tickets', title: 'New ticket', text: 'Rough notes in, Jira-ready ticket out.', icon: FilePen, tint: 'accent' },
  { to: '/test-cases', title: 'Test cases', text: 'Draft cases from a requirement.', icon: ListChecks, tint: 'slate' },
  { to: '/academy', title: 'Continue learning', text: 'Lessons, quizzes and reviews due.', icon: BookOpenCheck, tint: 'slate' },
  { to: '/toolbox', title: 'Toolbox', text: 'JSON, JWT, SQL, test data and more.', icon: SquareTerminal, tint: 'slate' },
] as const

const LINK = 'inline-flex items-center gap-1 text-sm font-semibold text-accent-700 no-underline hover:underline dark:text-accent-300'
// Type pills for recent tickets: defects read as problems (error colours), the rest stay neutral.
const typePill = (type: string) =>
  type === 'defect' || type === 'security_finding'
    ? 'bg-error-container text-on-error-container'
    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'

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
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{today}</p>
        <h1 className="mt-1">Dashboard</h1>
      </header>

      <nav aria-label="Quick start">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {QUICK.map((q) => (
            <li key={q.to}>
              <Link
                to={q.to}
                className="group flex h-full flex-col rounded-lg border border-slate-200 bg-white p-4 no-underline transition-colors duration-[120ms] ease-out hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 dark:hover:bg-slate-800/60"
              >
                <span className="flex items-center gap-3 font-display text-[0.9375rem] font-semibold text-slate-900 dark:text-slate-50">
                  <span
                    aria-hidden="true"
                    className={
                      'grid h-8 w-8 shrink-0 place-items-center rounded-md ' +
                      (q.tint === 'accent'
                        ? 'bg-accent-100 text-accent-700 dark:bg-accent-800/40 dark:text-accent-200'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200')
                    }
                  >
                    <q.icon className="h-[1.125rem] w-[1.125rem]" strokeWidth={1.75} />
                  </span>
                  <span className="flex-1">{q.title}</span>
                  <ArrowRight
                    aria-hidden="true"
                    className="h-4 w-4 text-slate-500 transition-transform duration-[120ms] ease-out group-hover:translate-x-0.5 dark:text-slate-400"
                    strokeWidth={1.75}
                  />
                </span>
                <span className="mt-3 block text-sm text-slate-600 dark:text-slate-300">{q.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
        <Card
          title="Recent tickets"
          action={
            <Link to="/tickets" className={LINK}>
              Open tickets
            </Link>
          }
        >
          {recent === null && <p className="text-sm text-slate-600 dark:text-slate-300">Ticket list not loaded.</p>}
          {recent && recent.length === 0 && (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              No tickets yet. <Link to="/tickets" className="text-accent-700 underline dark:text-accent-300">Write the first one</Link>.
            </p>
          )}
          {recent && recent.length > 0 && (
            <ul className="-my-2 divide-y divide-slate-200 dark:divide-slate-800">
              {recent.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-3">
                  <Link to={`/tickets/${t.id}`} className="min-w-0 flex-1 truncate text-slate-900 no-underline hover:underline dark:text-slate-50">
                    {t.title}
                  </Link>
                  <span className={'shrink-0 rounded-sm px-2 py-0.5 text-xs font-semibold ' + typePill(t.ticket_type)}>
                    {TICKET_TYPE_LABELS[t.ticket_type] ?? t.ticket_type}
                  </span>
                  <time dateTime={t.updated_at} className="w-40 shrink-0 text-right text-xs text-slate-600 dark:text-slate-300">
                    {formatDate(t.updated_at)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <ReviewsCard reviews={reviews} />
        </div>
        <div className="space-y-6">
      <Card
        title="System status"
        action={
          health && (
            <span
              role="img"
              aria-label={health.status === 'ok' ? 'All systems OK' : 'Something needs attention'}
              className={'h-2 w-2 rounded-full ' + (health.status === 'ok' ? 'bg-success' : 'bg-warning')}
            />
          )
        }
      >
        <div aria-live="polite" aria-busy={checking}>
          {healthError && (
            <p role="alert" className="text-red-800 dark:text-red-200">
              {healthError}
            </p>
          )}
          {!health && !healthError && <Loading label="Checking…" lines={3} card={false} />}
          {health && (
            <dl className="divide-y divide-slate-200 dark:divide-slate-800">
              <div className="flex items-center justify-between gap-3 pb-4">
                <dt className="text-sm font-semibold">Database</dt>
                <dd>
                  {health.db.status === 'ok' ? (
                    <StatusBadge tone="good">OK</StatusBadge>
                  ) : (
                    <StatusBadge tone="bad">Error</StatusBadge>
                  )}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-3 py-4">
                <dt className="text-sm font-semibold">Local AI</dt>
                <dd>
                  {health.ai ? (
                    <StatusBadge tone={AI_LABEL[health.ai.status].tone}>{AI_LABEL[health.ai.status].text}</StatusBadge>
                  ) : (
                    <StatusBadge tone="neutral">Unknown</StatusBadge>
                  )}
                </dd>
                {health.ai && (
                  <dd className="mt-2 w-full space-y-2">
                    <p className="rounded-md bg-slate-100 px-2.5 py-1.5 dark:bg-slate-800">
                      <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Model</span>
                      <code className="text-xs break-all">{health.ai.model}</code>
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{health.ai.message}</p>
                  </dd>
                )}
              </div>
              <div className="flex items-center justify-between gap-3 pt-4">
                <dt className="text-sm font-semibold">App version</dt>
                <dd className="font-mono text-xs tabular-nums">{health.app_version}</dd>
              </div>
            </dl>
          )}
        </div>
        <Button className="mt-5 w-full" onClick={() => void check()} loading={checking}>
          {!checking && <RefreshCw aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />}
          {checking ? 'Checking…' : 'Check again'}
        </Button>
      </Card>

      <Card
        title="Backups"
        action={
          lastBackup ? (
            <Cloud aria-hidden="true" className="h-[1.125rem] w-[1.125rem] text-slate-500 dark:text-slate-400" strokeWidth={1.75} />
          ) : (
            <CloudOff aria-hidden="true" className="h-[1.125rem] w-[1.125rem] text-slate-500 dark:text-slate-400" strokeWidth={1.75} />
          )
        }
      >
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          <p className="pb-4 text-sm">
            {lastBackup === undefined && 'Backup list not loaded.'}
            {lastBackup === null && 'No backups yet.'}
            {lastBackup && (
              <>
                Last backup: <time dateTime={lastBackup.created_at}>{formatDate(lastBackup.created_at)}</time>
              </>
            )}
          </p>
          <p className="pt-4">
            <Link to="/settings#backups" className={LINK}>
              Manage backups in Settings
              <ArrowRight aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
            </Link>
          </p>
        </div>
      </Card>

        </div>
      </div>

      <section
        aria-labelledby="waiting-title"
        className="flex gap-4 rounded-lg border border-slate-200 bg-slate-100 p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <span
          aria-hidden="true"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-slate-200 bg-white text-accent-700 dark:border-slate-700 dark:bg-slate-950 dark:text-accent-300"
        >
          <ClipboardList className="h-[1.125rem] w-[1.125rem]" strokeWidth={1.75} />
        </span>
        <div>
          <h2 id="waiting-title" className="font-display text-[1.0625rem] font-semibold">
            Waiting on you
          </h2>
          <p className="mt-1 max-w-[72ch] text-sm text-slate-600 dark:text-slate-300">
            All sections are built. Still open: reviewing the draft lessons (each shows “draft, not reviewed”), testing the
            AI on your own computer, and setting up rootless Docker if you want the automation lab.
          </p>
        </div>
      </section>
    </div>
  )
}

/** Mastered lessons due for a short re-quiz (spaced review). */
function ReviewsCard({ reviews }: { reviews: Reviews | null | undefined }) {
  const muted = 'text-sm text-slate-600 dark:text-slate-300'
  const next = reviews?.upcoming[0]
  return (
    <Card title="Due for review" action={<span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Spaced repetition</span>}>
      {reviews === undefined && <Loading label="Loading…" lines={2} card={false} />}
      {reviews === null && <p className={muted}>Review list not loaded.</p>}
      {reviews && reviews.scheduled_total === 0 && (
        <p className={'flex gap-3 rounded-md bg-slate-100 p-4 dark:bg-slate-800/60 ' + muted}>
          <Clock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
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
