import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import Button from '../components/Button'
import Card from '../components/Card'
import StatusBadge from '../components/StatusBadge'
import { api, ApiError, type AiStatus, type Backup, type Health } from '../lib/api'
import { formatDate } from '../lib/format'
import { usePageTitle } from './PageTitle'

const AI_LABEL: Record<AiStatus, { text: string; tone: 'good' | 'warn' | 'bad' | 'neutral' }> = {
  available: { text: 'Ready', tone: 'good' },
  model_missing: { text: 'Model not installed', tone: 'warn' },
  unavailable: { text: 'Not reachable', tone: 'bad' },
  disabled: { text: 'Turned off', tone: 'neutral' },
}

export default function DashboardPage() {
  usePageTitle('Dashboard')
  const [health, setHealth] = useState<Health | null>(null)
  const [healthError, setHealthError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const [lastBackup, setLastBackup] = useState<Backup | null | undefined>(undefined)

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
  }, [check])

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">Dashboard</h1>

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

      <Card title="What works now">
        <p>
          All sections are built. Still waiting on you: reviewing the 15 draft lessons (each shows “draft, not
          reviewed”), testing the AI on your own computer, and a decision on running lab code (the code runner stays
          off until then).
        </p>
      </Card>
    </div>
  )
}
