import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import Card from '../../components/Card'
import Notice from '../../components/Notice'
import StatusBadge from '../../components/StatusBadge'
import { api, ApiError, type LabSummary, type RunnerStatus } from '../../lib/api'
import { usePageTitle } from '../PageTitle'

export default function PracticePage() {
  usePageTitle('Practice')
  const [labs, setLabs] = useState<LabSummary[] | null>(null)
  const [runner, setRunner] = useState<RunnerStatus | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api
      .labs()
      .then((r) => {
        setLabs(r.items)
        setRunner(r.runner)
      })
      .catch((e: ApiError) => setError(e.message))
  }, [])

  return (
    <div className="max-w-4xl space-y-6">
      <h1>Practice</h1>
      <p>
        Hands-on labs. Each one is a small pretend system with a written set of rules and some planted defects. Nothing
        here touches a real system, and all data is fictional. Reset a lab any time to start again.
      </p>
      {error && <Notice tone="error">{error}</Notice>}
      {labs?.map((l) => (
        <Card key={l.key} title={l.title}>
          <p>{l.summary}</p>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            {l.defect_count} planted defects
            {l.best_score_pct !== null && <StatusBadge tone="neutral">{`Best: ${l.best_score_pct}%`}</StatusBadge>}
          </p>
          <p className="mt-3">
            <Link to={`/practice/${l.key}`} className="font-medium text-accent-700 underline dark:text-accent-300">
              Open the {l.title} lab
            </Link>
          </p>
        </Card>
      ))}
      <Card title="Automation: unit tests for a pricing rule">
        <p>Write Python unit tests; they run against the correct code and four versions with one planted defect each.</p>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          Code runner:
          {runner ? (
            <StatusBadge tone={runner.available ? 'good' : 'warn'}>{runner.available ? 'Ready' : 'Not available'}</StatusBadge>
          ) : (
            'checking…'
          )}
        </p>
        {runner && !runner.available && <p className="mt-1 text-sm">{runner.reason}</p>}
        <p className="mt-3">
          <Link to="/practice/automation" className="font-medium text-accent-700 underline dark:text-accent-300">
            Open the automation lab
          </Link>
        </p>
      </Card>
    </div>
  )
}
