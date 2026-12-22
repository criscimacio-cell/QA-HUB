import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import Button from '../../components/Button'
import Card from '../../components/Card'
import { TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import StatusBadge from '../../components/StatusBadge'
import { api, ApiError, type LabSession } from '../../lib/api'
import { SEVERITY_LABELS } from '../../lib/format'
import { usePageTitle } from '../PageTitle'
import { ApiSim, ClaimsSim, LoginSim, type Act } from './Simulators'
import Loading from '../../components/Loading'

export default function LabSessionPage() {
  const { id = '' } = useParams()
  const [s, setS] = useState<LabSession | null>(null)
  const [error, setError] = useState('')
  const [simKey, setSimKey] = useState(0)
  usePageTitle(s ? `${s.lab.title} lab` : 'Lab session')

  const load = useCallback(() => {
    api
      .labSession(id)
      .then(setS)
      .catch((e: ApiError) => setError(e.message))
  }, [id])
  useEffect(load, [load])

  const act: Act = async (action, params) => {
    try {
      const r = await api.labAct(id, action, params)
      setS(r.session)
      return r.result
    } catch (e) {
      setError((e as ApiError).message)
      return null
    }
  }

  async function reset() {
    try {
      setS(await api.labReset(id))
      setSimKey((k) => k + 1) // clear the simulator's form fields too
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  if (error && !s) return <Notice tone="error">{error}</Notice>
  if (!s) return <Loading label="Loading lab…" />
  const Sim = s.lab.key === 'login' ? LoginSim : s.lab.key === 'eligibility-api' ? ApiSim : ClaimsSim

  return (
    <div className="space-y-6">
      <p>
        <Link to={`/practice/${s.lab.key}`} className="text-accent-700 underline dark:text-accent-300">
          ← {s.lab.title} lab
        </Link>
      </p>
      <h1>{s.lab.title} lab</h1>
      <p>
        {s.mode === 'guided' ? 'Guided' : 'Independent'} session. {s.lab.objective}
      </p>
      {error && <Notice tone="error">{error}</Notice>}
      <Card title="Rules">
        <ul className="list-disc space-y-1 pl-6">
          {s.lab.contract.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </Card>
      {s.tasks.length > 0 && <Tasks tasks={s.tasks} />}
      <Card title="The system">
        <Sim key={simKey} session={s} act={act} />
        <div className="mt-4">
          <Button variant="secondary" onClick={() => void reset()}>
            Reset the system
          </Button>
        </div>
      </Card>
      <Findings s={s} onChange={setS} />
      <Check s={s} onChange={setS} />
    </div>
  )
}

function Tasks({ tasks }: { tasks: LabSession['tasks'] }) {
  const [shown, setShown] = useState<Record<number, boolean>>({})
  return (
    <Card title="Tasks">
      <ol className="list-decimal space-y-2 pl-6">
        {tasks.map((t, i) => (
          <li key={i}>
            {t.text}{' '}
            <button
              type="button"
              className="text-sm text-accent-700 underline dark:text-accent-300"
              aria-expanded={!!shown[i]}
              onClick={() => setShown((x) => ({ ...x, [i]: !x[i] }))}
            >
              {shown[i] ? `Hide hint ${i + 1}` : `Hint ${i + 1}`}
            </button>
            {shown[i] && <p className="text-sm">Hint: {t.hint}</p>}
          </li>
        ))}
      </ol>
    </Card>
  )
}

function Findings({ s, onChange }: { s: LabSession; onChange: (s: LabSession) => void }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  async function add() {
    if (!text.trim()) return setError('Describe what you found first.')
    try {
      onChange(await api.labAddFinding(s.id, text))
      setText('')
      setError('')
    } catch (e) {
      setError((e as ApiError).message)
    }
  }
  return (
    <Card title="My findings">
      <TextField
        label="What did you find?"
        value={text}
        onChange={setText}
        multiline
        rows={2}
        help="One defect per finding: what you did, what happened, which rule it breaks."
      />
      <div className="mt-2">
        <Button onClick={() => void add()}>Add finding</Button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <ul className="mt-3 space-y-2">
        {s.findings.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-300 p-2 dark:border-slate-700">
            <span className="whitespace-pre-wrap">{f.text}</span>
            <span className="flex gap-2">
              <Link to={`/tickets?notes=${encodeURIComponent(f.text)}`} className="text-sm underline">
                Write a ticket
              </Link>
              <Button variant="secondary" onClick={() => void api.labDeleteFinding(s.id, f.id).then(onChange)}>
                Remove
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function Check({ s, onChange }: { s: LabSession; onChange: (s: LabSession) => void }) {
  const [confirm, setConfirm] = useState(false)
  const [found, setFound] = useState<string[]>(s.found_defects ?? [])
  const [error, setError] = useState('')

  async function reveal() {
    try {
      onChange(await api.labReveal(s.id))
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  async function score() {
    try {
      onChange(await api.labScore(s.id, found))
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  if (!s.revealed) {
    return (
      <Card title="Check my findings">
        <p className="mb-3">When you are done, compare your findings with the planted defects.</p>
        {s.findings.length === 0 && !confirm ? (
          <Button variant="secondary" onClick={() => setConfirm(true)}>
            Show the answers
          </Button>
        ) : (
          <div className="space-y-2">
            {s.findings.length === 0 && <p>You have no findings yet. Show the answers anyway?</p>}
            <Button onClick={() => void reveal()}>Show the planted defects</Button>
          </div>
        )}
        {error && <Notice tone="error">{error}</Notice>}
      </Card>
    )
  }

  return (
    <Card title="Planted defects">
      <p className="mb-3">Tick the ones your findings describe. Be honest: this is for you.</p>
      <ul className="space-y-3">
        {s.defects!.map((d) => (
          <li key={d.id} className="rounded border border-slate-300 p-3 dark:border-slate-700">
            <label className="flex items-start gap-2 font-medium">
              <input
                type="checkbox"
                className="mt-1"
                checked={found.includes(d.id)}
                disabled={s.score_pct !== null}
                onChange={(e) => setFound((f) => (e.target.checked ? [...f, d.id] : f.filter((x) => x !== d.id)))}
              />
              {d.id}: {d.title}
            </label>
            <p className="mt-1 text-sm">
              Breaks {d.contract_ref}. Suggested severity {SEVERITY_LABELS[d.severity] ?? d.severity}.
            </p>
            <p className="mt-1 text-sm">How to find it: {d.how_to_find}</p>
            <p className="mt-1 text-sm">{d.explanation}</p>
          </li>
        ))}
      </ul>
      {s.score_pct === null ? (
        <div className="mt-3">
          <Button onClick={() => void score()}>Record my result</Button>
        </div>
      ) : (
        <div role="status" className="mt-3">
          <StatusBadge tone={s.score_pct === 100 ? 'good' : 'neutral'}>{`You found ${s.score_pct}%`}</StatusBadge>{' '}
          Start a new session to try again with a clean system.
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </Card>
  )
}
