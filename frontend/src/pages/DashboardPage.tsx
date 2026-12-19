import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import Button from '../components/Button'
import Card from '../components/Card'
import StatusBadge from '../components/StatusBadge'
import { api, ApiError, type AiStatus, type Backup, type Health, type TicketSummary } from '../lib/api'
import { formatDate, TICKET_TYPE_LABELS } from '../lib/format'
import { usePageTitle } from './PageTitle'

const AI_LABEL: Record<AiStatus, { text: string; tone: 'good' | 'warn' | 'bad' | 'neutral' }> = {
  available: { text: 'Ready', tone: 'good' },
  model_missing: { text: 'Model not installed', tone: 'warn' },
  unavailable: { text: 'Not reachable', tone: 'bad' },
  disabled: { text: 'Turned off', tone: 'neutral' },
}

const QUICK = [
  { to: '/tickets', title: 'New ticket', text: 'Rough notes in, Jira-ready ticket out.' },
  { to: '/test-cases', title: 'Test cases', text: 'Draft cases from a requirement.' },
  { to: '/academy', title: 'Continue learning', text: 'Lessons and quizzes, Tracks 1–3.' },
  { to: '/toolbox', title: 'Toolbox', text: 'JSON, JWT, SQL, test data and more.' },
]

export default function DashboardPage() {
  usePageTitle('Dashboard')
  const [health, setHealth] = useState<Health | null>(null)
  const [healthError, setHealthError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const [lastBackup, setLastBackup] = useState<Backup | null | undefined>(undefined)
  const [recent, setRecent] = useState<TicketSummary[] | null>(null)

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
        <div className="space-y-6">
      <Card title="System status">
        <div aria-live="polite" aria-busy={checking}>
          {healthError && (
            <p role="alert" className="text-red-800 dark:text-red-200">
              {healthError}
            </p>
          )}
          {!health && !healthError && <p>Checking…</p>}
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
        <Button className="mt-4" onClick={() => void check()} disabled={checking}>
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
          All sections are built. Still open: reviewing the 15 draft lessons (each shows “draft, not reviewed”),
          testing the AI on your own computer, and a decision on running lab code (the code runner stays off until
          then).
        </p>
      </Card>
    </div>
  )
}
