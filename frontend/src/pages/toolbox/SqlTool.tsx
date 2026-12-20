import { useEffect, useState } from 'react'
import Button from '../../components/Button'
import { TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { ApiError, api, type SqlResult } from '../../lib/api'

const STARTER = "SELECT c.id, p.name, c.amount, c.status\nFROM claims c JOIN patients p ON p.id = c.patient_id\nORDER BY c.id;"

export default function SqlTool() {
  const [sql, setSql] = useState(STARTER)
  const [schema, setSchema] = useState<Awaited<ReturnType<typeof api.sqlSchema>> | null>(null)
  const [result, setResult] = useState<SqlResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.sqlSchema().then(setSchema, () => setSchema(null))
  }, [])

  const run = async () => {
    setBusy(true)
    setError('')
    try {
      setResult(await api.runSql(sql))
    } catch (e) {
      setResult(null)
      setError(e instanceof ApiError ? e.message : 'The query failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <Notice>
        Practice SQL on a fresh in-memory database with synthetic sample tables. Every run starts from the same data, and
        changes are thrown away. {schema?.note}
      </Notice>
      {schema && (
        <details>
          <summary className="cursor-pointer font-medium">Tables</summary>
          <ul className="mt-2 font-mono text-sm">
            {schema.tables.map((t) => (
              <li key={t.name}>
                {t.name}({t.columns.map((c) => `${c.name} ${c.type}`).join(', ')})
              </li>
            ))}
          </ul>
        </details>
      )}
      <TextField label="SQL" value={sql} onChange={setSql} multiline rows={6} />
      <Button onClick={run} disabled={busy || !sql.trim()}>
        {busy ? 'Running…' : 'Run'}
      </Button>
      {error && <Notice tone="error">{error}</Notice>}
      {result && (
        <div className="overflow-auto" aria-live="polite">
          {result.columns.length === 0 ? (
            <p>Done. {result.changes} {result.changes === 1 ? 'row' : 'rows'} changed (in the throwaway copy).</p>
          ) : (
            <table className="text-left text-sm">
              <caption className="text-left font-medium">
                {result.rows.length} {result.rows.length === 1 ? 'row' : 'rows'}{result.truncated ? ' (first 500 shown)' : ''}
              </caption>
              <thead>
                <tr>
                  {result.columns.map((c) => (
                    <th key={c} scope="col" className="pr-4">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r, i) => (
                  <tr key={i} className="border-t border-slate-200 dark:border-slate-800">
                    {r.map((v, j) => (
                      <td key={j} className="pr-4 font-mono">
                        {v === null ? 'NULL' : String(v)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
