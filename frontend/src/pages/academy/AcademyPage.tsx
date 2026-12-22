import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import Card from '../../components/Card'
import Notice from '../../components/Notice'
import StatusBadge from '../../components/StatusBadge'
import { api, ApiError, type Track } from '../../lib/api'
import { usePageTitle } from '../PageTitle'
import Loading from '../../components/Loading'

export default function AcademyPage() {
  usePageTitle('Academy')
  const [tracks, setTracks] = useState<Track[] | null>(null)
  const [problems, setProblems] = useState<string[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .tracks()
      .then((r) => {
        setTracks(r.tracks)
        setProblems(r.content_problems)
      })
      .catch((e: ApiError) => setError(e.message))
  }, [])

  return (
    <div className="space-y-6">
      <h1>Academy</h1>
      <p>
        Short lessons in plain English, each with a quiz. A lesson counts as mastered when you pass its quiz with 80% or
        more. Skip what you already know; you can come back any time.{' '}
        <Link to="/academy/dictionary" className="text-accent-700 underline dark:text-accent-300">
          Open the QA dictionary
        </Link>
        .
      </p>
      <Notice tone="warn" title="Draft lessons">
        Lessons marked "Draft, not reviewed" have not been checked by the owner yet. They may contain mistakes.
      </Notice>
      {error && <Notice tone="error">Lessons could not be loaded: {error}</Notice>}
      {problems.length > 0 && (
        <Notice tone="error" title="Some content files have problems">
          <ul className="list-disc pl-6">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </Notice>
      )}
      {!tracks && !error && <Loading label="Loading lessons…" lines={5} />}
      {tracks?.map((t) => (
        <Card key={t.key} title={`Track ${t.number}: ${t.title}`}>
          <p className="mb-3">{t.description}</p>
          <p className="mb-2 text-sm">
            {t.lessons.filter((l) => l.mastered).length} of {t.lessons.length} mastered
          </p>
          <ol className="divide-y divide-slate-200 dark:divide-slate-800">
            {t.lessons.map((l) => (
              <li key={l.key} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link to={`/academy/${l.key}`} className="font-medium text-accent-700 underline dark:text-accent-300">
                  {l.title}
                </Link>
                <span className="flex flex-wrap items-center gap-2 text-sm">
                  {l.level} · {l.minutes} min
                  {l.mastered ? (
                    <StatusBadge tone="good">Mastered</StatusBadge>
                  ) : l.attempts ? (
                    <StatusBadge tone="neutral">{`Best ${l.best_score_pct}%`}</StatusBadge>
                  ) : null}
                  {!l.reviewed && <StatusBadge tone="warn">Draft, not reviewed</StatusBadge>}
                </span>
              </li>
            ))}
          </ol>
        </Card>
      ))}
    </div>
  )
}
