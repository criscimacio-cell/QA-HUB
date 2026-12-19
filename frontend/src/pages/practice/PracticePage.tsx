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
      <h1 className="text-2xl font-semibold">Practice</h1>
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
      {runner && !runner.available && (
        <Card title="Code runner (automation labs)">
          <Notice tone="warn" title="Turned off">
            {runner.reason}
          </Notice>
          <button
            type="button"
            disabled
            aria-describedby="runner-why"
            className="mt-3 cursor-not-allowed rounded bg-slate-300 px-4 py-2 text-sm font-medium text-slate-800 dark:bg-slate-700 dark:text-slate-100"
          >
            Run code
          </button>
          <p id="runner-why" className="mt-1 text-sm">
            Disabled until decision {runner.decision} is made.
          </p>
        </Card>
      )}
    </div>
  )
}
