import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import Button from '../../components/Button'
import Card from '../../components/Card'
import Notice from '../../components/Notice'
import { api, ApiError, type LabDetail } from '../../lib/api'
import { formatDate } from '../../lib/format'
import { usePageTitle } from '../PageTitle'
import Loading from '../../components/Loading'

export default function LabPage() {
  const { key = '' } = useParams()
  const navigate = useNavigate()
  const [lab, setLab] = useState<LabDetail | null>(null)
  const [error, setError] = useState('')
  usePageTitle(lab ? `${lab.title} lab` : 'Lab')

  useEffect(() => {
    api
      .lab(key)
      .then(setLab)
      .catch((e: ApiError) => setError(e.message))
  }, [key])

  async function start(mode: 'guided' | 'independent') {
    try {
      const s = await api.startLab(key, mode)
      navigate(`/practice/session/${s.id}`)
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  if (error) return <Notice tone="error">{error}</Notice>
  if (!lab) return <Loading label="Loading lab…" />
  return (
    <div className="max-w-3xl space-y-6">
      <p>
        <Link to="/practice" className="text-accent-700 underline dark:text-accent-300">
          ← Practice
        </Link>
      </p>
      <h1>{lab.title} lab</h1>
      <p>{lab.objective}</p>
      <Card title="The rules this system must follow">
        <ul className="list-disc space-y-1 pl-6">
          {lab.contract.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </Card>
      <Card title="Start">
        <p className="mb-3">
          <strong>Guided</strong> gives you tasks and hints. <strong>Independent</strong> gives you only the rules.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void start('guided')}>Start guided</Button>
          <Button variant="secondary" onClick={() => void start('independent')}>
            Start independent
          </Button>
        </div>
      </Card>
      {lab.sessions && lab.sessions.length > 0 && (
        <Card title="Earlier sessions">
          <ul className="space-y-1">
            {lab.sessions.map((s) => (
              <li key={s.id}>
                <Link to={`/practice/session/${s.id}`} className="underline">
                  {formatDate(s.started_at)} · {s.mode}
                </Link>
                {s.score_pct !== null ? ` · ${s.score_pct}%` : ' · not finished'}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
