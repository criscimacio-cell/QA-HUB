import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import Card from '../../components/Card'
import Notice from '../../components/Notice'
import StatusBadge from '../../components/StatusBadge'
import { api, ApiError, type Progress } from '../../lib/api'
import { formatDate, formatDay } from '../../lib/format'
import { usePageTitle } from '../PageTitle'
import Loading from '../../components/Loading'

export default function ProgressPage() {
  usePageTitle('Progress')
  const [p, setP] = useState<Progress | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api
      .progress()
      .then(setP)
      .catch((e: ApiError) => setError(e.message))
  }, [])

  return (
    <div className="space-y-6">
      <h1>Progress</h1>
      {error && <Notice tone="error">{error}</Notice>}
      {!p && !error && <Loading label="Loading progress…" lines={5} />}
      {p && (
        <>
          <p>{p.rule} Opening a lesson does not count; only quiz results do.</p>
          <p className="text-lg">
            <strong>
              {p.lessons_mastered} of {p.lessons_total}
            </strong>{' '}
            lessons mastered.
          </p>
          {p.tracks.map((t) => (
            <Card key={t.key} title={`${t.title}: ${t.mastered} of ${t.total}`}>
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Lessons in {t.title}</caption>
                <thead>
                  <tr>
                    <th scope="col" className="py-1">Lesson</th>
                    <th scope="col">Status</th>
                    <th scope="col">Best score</th>
                    <th scope="col">Attempts</th>
                    <th scope="col">Next review</th>
                  </tr>
                </thead>
                <tbody>
                  {t.lessons.map((l) => (
                    <tr key={l.key} className="border-t border-slate-200 dark:border-slate-800">
                      <td className="py-1">
                        <Link to={`/academy/${l.key}`} className="underline">
                          {l.title}
                        </Link>
                      </td>
                      <td>
                        {l.mastered ? (
                          <StatusBadge tone="good">Mastered</StatusBadge>
                        ) : l.attempts ? (
                          <StatusBadge tone="neutral">Not yet</StatusBadge>
                        ) : (
                          'Not started'
                        )}
                      </td>
                      <td>{l.best_score_pct === null ? '—' : `${l.best_score_pct}%`}</td>
                      <td>{l.attempts}</td>
                      <td>
                        {!l.review_due_on ? (
                          '—'
                        ) : l.review_due ? (
                          <Link to={`/academy/${l.key}#quiz`} className="underline">
                            Due now
                          </Link>
                        ) : (
                          formatDay(l.review_due_on)
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          ))}
          <Card title="Recent quiz attempts">
            {p.recent_attempts.length === 0 ? (
              <p>No quiz attempts yet.</p>
            ) : (
              <ul className="space-y-1">
                {p.recent_attempts.map((a, i) => (
                  <li key={i}>
                    {a.title}: {a.score_pct}% {a.passed ? '(passed)' : '(not passed)'} · {formatDate(a.created_at)}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
