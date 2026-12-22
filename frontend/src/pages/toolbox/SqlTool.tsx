import { useEffect, useMemo, useState } from 'react'
import Button from '../../components/Button'
import { INPUT, SelectField } from '../../components/Field'
import Notice from '../../components/Notice'
import { ApiError, api, type SqlResult } from '../../lib/api'
import { toCsv } from '../../lib/tools'
import { downloadBlob, markdownTable } from '../../lib/toolsPro'
import { CopyButton, Facts, ROW, TD, TH } from './kit'

const STARTER = "SELECT c.id, p.name, c.amount, c.status\nFROM claims c JOIN patients p ON p.id = c.patient_id\nORDER BY c.id;"
const HISTORY_KEY = 'qa-companion.sql-history'

const EXAMPLES = [
  { label: 'Join claims to patients', sql: STARTER },
  { label: 'Count by status', sql: 'SELECT status, COUNT(*) AS claims, SUM(amount) AS total\nFROM claims\nGROUP BY status\nORDER BY claims DESC;' },
  { label: 'Find duplicates', sql: 'SELECT patient_id, amount, COUNT(*) AS times\nFROM claims\nGROUP BY patient_id, amount\nHAVING COUNT(*) > 1;' },
  // No example points at the planted data problems: finding them is the exercise.
  { label: 'Rows with an empty column', sql: 'SELECT *\nFROM patients\nWHERE plan IS NULL;' },
  { label: 'Dates in a range', sql: "SELECT id, service_date, status\nFROM claims\nWHERE service_date BETWEEN '2026-01-05' AND '2026-01-10'\nORDER BY service_date;" },
]

function loadHistory(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 15) : []
  } catch {
    return []
  }
}

export default function SqlTool() {
  const [sql, setSql] = useState(STARTER)
  const [schema, setSchema] = useState<Awaited<ReturnType<typeof api.sqlSchema>> | null>(null)
  const [result, setResult] = useState<SqlResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [ms, setMs] = useState(0)
  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 } | null>(null)
  const [history, setHistory] = useState<string[]>(loadHistory)

  useEffect(() => {
    api.sqlSchema().then(setSchema, () => setSchema(null))
  }, [])

  const run = async () => {
    if (!sql.trim() || busy) return
    setBusy(true)
    setError('')
    setSort(null)
    const t0 = performance.now()
    try {
      setResult(await api.runSql(sql))
      setMs(Math.round(performance.now() - t0))
      const next = [sql.trim(), ...history.filter((h) => h !== sql.trim())].slice(0, 15)
      setHistory(next)
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
    } catch (e) {
      setResult(null)
      setError(e instanceof ApiError ? e.message : 'The query failed.')
    } finally {
      setBusy(false)
    }
  }

  const rows = useMemo(() => {
    if (!result || !sort) return result?.rows ?? []
    return [...result.rows].sort((a, b) => {
      const x = a[sort.col]
      const y = b[sort.col]
      if (x === y) return 0
      if (x === null) return -sort.dir
      if (y === null) return sort.dir
      return sort.dir * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y)))
    })
  }, [result, sort])

  return (
    <div className="space-y-3">
      <Notice>
        Practice SQL on a fresh in-memory database with synthetic sample tables. Every run starts from the same data, and changes are thrown away. {schema?.note}
      </Notice>
      <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="space-y-3">
          {schema && (
            <div>
              <h3 className="text-sm font-semibold">Tables</h3>
              <ul className="mt-1 space-y-2 text-sm">
                {schema.tables.map((t) => (
                  <li key={t.name}>
                    <button type="button" className="font-mono font-medium text-accent-800 hover:underline dark:text-accent-300" onClick={() => setSql(`SELECT *\nFROM ${t.name}\nLIMIT 20;`)}>
                      {t.name}
                    </button>
                    <div className="font-mono text-xs text-slate-600 dark:text-slate-400">{t.columns.map((c) => `${c.name} ${c.type}`).join(', ')}</div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <SelectField
            label="Examples"
            value=""
            onChange={(v) => v && setSql(v)}
            options={[{ value: '', label: 'Choose…' }, ...EXAMPLES.map((e) => ({ value: e.sql, label: e.label }))]}
          />
          {history.length > 0 && (
            <SelectField
              label="Recent queries"
              value=""
              onChange={(v) => v && setSql(v)}
              options={[{ value: '', label: `Choose (${history.length})…` }, ...history.map((h) => ({ value: h, label: h.replace(/\s+/g, ' ').slice(0, 60) }))]}
            />
          )}
        </aside>
        <div className="min-w-0 space-y-3">
          <div>
            <label htmlFor="sql-editor" className="block text-sm font-medium text-slate-800 dark:text-slate-200">
              SQL
            </label>
            <textarea
              id="sql-editor"
              value={sql}
              rows={8}
              spellCheck={false}
              aria-describedby="sql-help"
              onChange={(e) => setSql(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault()
                  run()
                }
              }}
              className={INPUT + ' font-mono text-sm'}
            />
            <p id="sql-help" className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Ctrl+Enter runs the query. Click a table name to look at its rows.
            </p>
          </div>
          <Button onClick={run} loading={busy} disabled={!sql.trim()}>
            {busy ? 'Running…' : 'Run'}
          </Button>
          {error && <Notice tone="error">{error}</Notice>}
          {result && (
            <div className="space-y-2" aria-live="polite">
              {result.columns.length === 0 ? (
                <p>
                  Done. {result.changes} {result.changes === 1 ? 'row' : 'rows'} changed (in the throwaway copy).
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-3">
                    <Facts items={[`${result.rows.length} ${result.rows.length === 1 ? 'row' : 'rows'}${result.truncated ? ' (first 500 shown)' : ''}`, `${ms} ms`]} />
                    <CopyButton text={markdownTable(result.columns, rows)} label="Copy as Markdown table" />
                    <Button variant="secondary" className="px-2 py-1" onClick={() => downloadBlob('query-result.csv', toCsv([result.columns, ...rows]), 'text/csv')}>
                      Download CSV
                    </Button>
                  </div>
                  <div tabIndex={0} className="max-h-[32rem] overflow-auto">
                    <table className="text-sm">
                      <caption className="sr-only">Query result</caption>
                      <thead>
                        <tr>
                          {result.columns.map((c, i) => (
                            <th key={c + i} scope="col" aria-sort={sort?.col === i ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined} className={TH}>
                              <button type="button" className="font-medium hover:underline" onClick={() => setSort(sort?.col === i && sort.dir === 1 ? { col: i, dir: -1 } : { col: i, dir: 1 })}>
                                {c}
                                {sort?.col === i ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
                              </button>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r, i) => (
                          <tr key={i} className={ROW}>
                            {r.map((v, j) => (
                              <td key={j} className={TD + ' font-mono'}>
                                {v === null ? <span className="text-slate-500">NULL</span> : String(v)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
