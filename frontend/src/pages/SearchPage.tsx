import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import Notice from '../components/Notice'
import { ApiError, api, type SearchResult } from '../lib/api'
import { usePageTitle } from './PageTitle'
import Highlight from '../components/Highlight'

const KIND_LABELS: Record<SearchResult['kind'], string> = {
  ticket: 'Ticket',
  test_suite: 'Test suite',
  knowledge: 'Knowledge',
  checklist: 'Checklist',
  note: 'Lesson note',
  lesson: 'Lesson',
  dictionary: 'Dictionary',
}

export default function SearchPage() {
  const [params] = useSearchParams()
  const q = params.get('q') ?? ''
  usePageTitle(q ? `Search: ${q}` : 'Search')
  const [results, setResults] = useState<SearchResult[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    setError('')
    if (!q.trim()) {
      setResults(null)
      return
    }
    api.search(q).then(
      (r) => setResults(r.results),
      (e: ApiError) => setError(e.message),
    )
  }, [q])

  return (
    <div className="space-y-4">
      <h1>Search</h1>
      {!q && <p>Type in the search box at the top to search tickets, test suites, knowledge, notes, lessons and the dictionary.</p>}
      {error && <Notice tone="error">{error}</Notice>}
      {results && (
        <>
          <p role="status">
            {results.length} {results.length === 1 ? 'result' : 'results'} for “{q}”
          </p>
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {results.map((r, i) => (
              <li key={`${r.url}-${i}`} className="py-2">
                <span className="mr-2 rounded bg-slate-200 px-2 py-0.5 text-xs dark:bg-slate-800">{KIND_LABELS[r.kind]}</span>
                <Link to={r.url} className="font-medium text-accent-700 underline dark:text-accent-300">
                  {r.title}
                </Link>
                {r.detail && <p className="text-sm text-slate-700 dark:text-slate-300"><Highlight text={r.detail} /></p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
