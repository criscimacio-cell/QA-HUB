import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import Button from '../../components/Button'
import Card from '../../components/Card'
import { TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { api, ApiError, type Analysis, type SuiteSummary } from '../../lib/api'
import { formatDate } from '../../lib/format'
import { usePageTitle } from '../PageTitle'
import { useUnsavedChanges } from '../../lib/useUnsavedChanges'

export default function TestCasesPage() {
  usePageTitle('Test Cases')
  return (
    <div className="max-w-4xl space-y-6">
      <h1>Test Cases</h1>
      <p>
        Paste a requirement. The app lists the testable statements, flags unclear words and gaps, and drafts cases you
        then review. Cases have no pass/fail column: this is for designing tests, not running them.
      </p>
      <NewSuite />
      <SuiteList />
    </div>
  )
}

function NewSuite() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [module, setModule] = useState('')
  const [text, setText] = useState('')
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const { allowNavigation } = useUnsavedChanges(name.trim() !== '' || module.trim() !== '' || text.trim() !== '')

  async function check() {
    if (!text.trim()) {
      setErrors({ text: 'Paste the requirement text first.' })
      return
    }
    setErrors({})
    setBusy(true)
    try {
      setAnalysis(await api.analyzeRequirements(text))
    } catch (e) {
      setErrors({ form: (e as ApiError).message })
    } finally {
      setBusy(false)
    }
  }

  async function create(generate: 'rules' | 'none') {
    const e: Record<string, string> = {}
    if (!name.trim()) e.name = 'Give the suite a name.'
    if (!text.trim()) e.text = 'Paste the requirement text first.'
    setErrors(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try {
      const s = await api.createSuite({ name: name.trim(), requirement_text: text, module: module.trim(), generate })
      allowNavigation()
      navigate(`/test-cases/${s.id}`)
    } catch (err) {
      setErrors({ form: (err as ApiError).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="New test suite">
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Suite name" value={name} onChange={setName} error={errors.name} required />
          <TextField label="Module" value={module} onChange={setModule} help="Optional, e.g. Claims" />
        </div>
        <TextField
          label="Requirement text"
          value={text}
          onChange={setText}
          multiline
          rows={6}
          error={errors.text}
          required
          help="Statements with must, shall, should, will or cannot become numbered requirements R-1, R-2…"
        />
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => void check()} disabled={busy}>
            Check requirement
          </Button>
          <Button onClick={() => void create('rules')} disabled={busy}>
            Create suite with draft cases
          </Button>
          <Button variant="secondary" onClick={() => void create('none')} disabled={busy}>
            Create empty suite
          </Button>
        </div>
        {errors.form && <Notice tone="error">{errors.form}</Notice>}
        {analysis && <AnalysisView a={analysis} />}
      </div>
    </Card>
  )
}

function AnalysisView({ a }: { a: Analysis }) {
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold">Requirement check</h3>
      {a.testable_statements.length === 0 ? (
        <Notice tone="warn">No testable statement found. Add must/shall/should sentences or ask for clearer rules.</Notice>
      ) : (
        <ol className="space-y-1">
          {a.testable_statements.map((s) => (
            <li key={s.ref}>
              <strong>{s.ref}</strong> {s.text}
              {s.ambiguous.length > 0 && (
                <span className="ml-2 rounded bg-amber-100 px-2 text-sm text-amber-900 dark:bg-amber-900 dark:text-amber-100">
                  unclear: {s.ambiguous.join(', ')}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
      {a.gaps.length > 0 && (
        <div>
          <p className="font-medium">Questions to ask before testing</p>
          <ul className="list-disc pl-6">
            {a.gaps.map((g, i) => (
              <li key={i}>{g.text}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function SuiteList() {
  const [items, setItems] = useState<SuiteSummary[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api
      .listSuites()
      .then((r) => setItems(r.items))
      .catch((e: ApiError) => setError(e.message))
  }, [])
  return (
    <Card title="Saved suites">
      {error && <Notice tone="error">{error}</Notice>}
      {items && items.length === 0 && <p>No suites yet.</p>}
      {items && items.length > 0 && (
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {items.map((s) => (
            <li key={s.id} className="py-2">
              <Link to={`/test-cases/${s.id}`} className="font-medium text-accent-700 underline dark:text-accent-300">
                {s.name}
              </Link>
              <span className="block text-sm text-slate-600 dark:text-slate-300">
                {s.case_count} cases · {formatDate(s.updated_at)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
