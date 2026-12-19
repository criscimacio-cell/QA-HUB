import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { api, ApiError, type Term } from '../../lib/api'
import { usePageTitle } from '../PageTitle'

export default function DictionaryPage() {
  usePageTitle('QA dictionary')
  const [q, setQ] = useState('')
  const [items, setItems] = useState<Term[] | null>(null)
  const [reviewed, setReviewed] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const h = setTimeout(() => {
      api
        .dictionary(q.trim())
        .then((r) => {
          setItems(r.items)
          setReviewed(r.reviewed)
          setError('')
        })
        .catch((e: ApiError) => setError(e.message))
    }, 200)
    return () => clearTimeout(h)
  }, [q])

  return (
    <div className="max-w-3xl space-y-6">
      <p>
        <Link to="/academy" className="text-accent-700 underline dark:text-accent-300">
          ← Academy
        </Link>
      </p>
      <h1 className="text-2xl font-semibold">QA dictionary</h1>
      <p>Each word in plain English, an everyday example, the technical meaning, and a Taglish line.</p>
      {!reviewed && <Notice tone="warn">Draft: the owner has not reviewed these entries, including the Taglish lines.</Notice>}
      <TextField label="Search words" value={q} onChange={setQ} help="English or Taglish, e.g. regression or nasira" />
      {error && <Notice tone="error">{error}</Notice>}
      {items && items.length === 0 && <p>No word matches "{q}".</p>}
      <dl className="space-y-4">
        {items?.map((t) => (
          <div key={t.slug} id={t.slug} className="rounded border border-slate-300 p-4 dark:border-slate-700">
            <dt className="text-lg font-semibold">{t.term}</dt>
            <dd className="mt-1">{t.plain}</dd>
            {t.analogy && <dd className="mt-1">Like: {t.analogy}</dd>}
            {t.technical && <dd className="mt-1 text-sm">Technical: {t.technical}</dd>}
            <dd className="mt-1 text-sm">
              <span lang="fil">Taglish: {t.taglish}</span>
            </dd>
            {t.lesson && t.lesson_title && (
              <dd className="mt-1 text-sm">
                Lesson:{' '}
                <Link to={`/academy/${t.lesson}`} className="underline">
                  {t.lesson_title}
                </Link>
              </dd>
            )}
          </div>
        ))}
      </dl>
    </div>
  )
}
