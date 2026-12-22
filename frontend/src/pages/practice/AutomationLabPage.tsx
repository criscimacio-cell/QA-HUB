import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router'
import Button from '../../components/Button'
import Card from '../../components/Card'
import Notice from '../../components/Notice'
import StatusBadge from '../../components/StatusBadge'
import { ApiError, api, type AutomationDefect, type AutomationLab, type RunResult, type RunnerStatus } from '../../lib/api'
import { usePageTitle } from '../PageTitle'
import Loading from '../../components/Loading'

const CODE_KEY = 'qa-companion-automation-code'

function savedCode(): string | null {
  try {
    return localStorage.getItem(CODE_KEY)
  } catch {
    return null
  }
}

export default function AutomationLabPage() {
  usePageTitle('Automation lab')
  const [lab, setLab] = useState<AutomationLab | null>(null)
  const [runner, setRunner] = useState<RunnerStatus | null>(null)
  const [code, setCode] = useState('')
  const [result, setResult] = useState<RunResult | null>(null)
  const [defects, setDefects] = useState<AutomationDefect[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(false)
  const editorId = useId()

  useEffect(() => {
    api.automationLab().then(
      (l) => {
        setLab(l)
        setRunner(l.runner)
        setCode(savedCode() ?? l.starter)
      },
      (e: ApiError) => setError(e.message),
    )
  }, [])

  useEffect(() => {
    try {
      if (code) localStorage.setItem(CODE_KEY, code)
    } catch {
      /* storage blocked: the code just is not kept */
    }
  }, [code])

  const recheck = async () => {
    setChecking(true)
    try {
      setRunner(await api.runnerStatus(true))
    } finally {
      setChecking(false)
    }
  }

  const run = async () => {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      setResult(await api.automationRun(code))
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setBusy(false)
    }
  }

  if (!lab) return error ? <Notice tone="error">{error}</Notice> : <Loading label="Loading…" />

  return (
    <div className="space-y-6">
      <p>
        <Link to="/practice" className="text-accent-700 underline dark:text-accent-300">
          ← Practice
        </Link>
      </p>
      <h1>{lab.title}</h1>
      <p>{lab.summary} A test that fails on the correct code counts for nothing, so read the rules carefully.</p>

      <Card title="The rules">
        <pre className="text-sm whitespace-pre-wrap">{lab.spec}</pre>
      </Card>

      <Card title="Code runner">
        {runner && (
          <div className="space-y-3">
            <p className="flex items-center gap-2">
              <StatusBadge tone={runner.available ? 'good' : 'warn'}>{runner.available ? 'Ready' : 'Not available'}</StatusBadge>
              <span className="text-sm">{runner.reason}</span>
            </p>
            {!runner.available && runner.setup && runner.state !== 'turned_off' && (
              <details>
                <summary className="cursor-pointer text-sm font-medium">How to set up rootless Docker on Ubuntu</summary>
                <ol className="mt-2 list-decimal space-y-1 pl-6 text-sm">
                  {runner.setup.map((s) => (
                    <li key={s}>
                      <code>{s}</code>
                    </li>
                  ))}
                </ol>
                <p className="mt-2 text-sm">
                  Then click “Check again”. Your code runs only with no network, a read-only file system and strict memory,
                  CPU and time limits.
                </p>
              </details>
            )}
            <Button variant="secondary" onClick={() => void recheck()} loading={checking}>
              {checking ? 'Checking…' : 'Check again'}
            </Button>
          </div>
        )}
      </Card>

      <section aria-labelledby={`${editorId}-label`} className="space-y-3">
        <div className="flex items-baseline justify-between">
          <label id={`${editorId}-label`} htmlFor={editorId} className="font-semibold">
            Your tests (test_user.py)
          </label>
          <button
            type="button"
            className="text-sm text-accent-700 underline dark:text-accent-300"
            onClick={() => window.confirm('Replace your code with the starter file?') && setCode(lab.starter)}
          >
            Reset to starter
          </button>
        </div>
        <textarea
          id={editorId}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Tab' && !e.shiftKey) {
              // Indent with 4 spaces; press Escape first to move focus out with Tab.
              e.preventDefault()
              const t = e.currentTarget
              const { selectionStart: s, selectionEnd: end } = t
              const next = code.slice(0, s) + '    ' + code.slice(end)
              setCode(next)
              requestAnimationFrame(() => t.setSelectionRange(s + 4, s + 4))
            } else if (e.key === 'Escape') {
              e.currentTarget.blur()
            }
          }}
          spellCheck={false}
          rows={22}
          aria-describedby={`${editorId}-help`}
          className="w-full rounded-md border border-slate-300 bg-white p-3 font-mono text-sm leading-6 dark:border-slate-700 dark:bg-slate-950"
        />
        <p id={`${editorId}-help`} className="text-sm text-slate-600 dark:text-slate-300">
          Tab indents. Press Escape, then Tab, to leave the editor. Your code is kept in this browser.
        </p>
        <div className="flex items-center gap-3">
          <Button onClick={() => void run()} loading={busy} disabled={!runner?.available || !code.trim()}>
            {busy ? 'Running…' : 'Run code'}
          </Button>
          {!runner?.available && <span className="text-sm">Run is off until the code runner is ready.</span>}
        </div>
      </section>

      {error && <Notice tone="error">{error}</Notice>}
      <div aria-live="polite">{result && <Results result={result} />}</div>

      <Card title="The planted defects">
        {defects ? (
          <ul className="space-y-3">
            {defects.map((d, i) => (
              <li key={d.id}>
                <p className="font-medium">
                  Variant {i + 1} ({d.rule}): {d.title}
                </p>
                <p className="text-sm">{d.explanation}</p>
              </li>
            ))}
          </ul>
        ) : (
          <Button variant="secondary" onClick={() => void api.automationDefects().then((r) => setDefects(r.items))}>
            Show the planted defects
          </Button>
        )}
      </Card>
    </div>
  )
}

function Results({ result }: { result: RunResult }) {
  const tone = result.outcome === 'ok' ? 'good' : result.outcome === 'invalid_tests' ? 'warn' : 'error'
  return (
    <Card title="Result">
      <div className="space-y-3">
        <Notice tone={tone}>{result.message}</Notice>
        {result.variants && result.variants.length > 0 && (
          <table className="text-left text-sm">
            <thead>
              <tr>
                <th scope="col" className="pr-6">
                  Version
                </th>
                <th scope="col">Your tests</th>
              </tr>
            </thead>
            <tbody>
              {result.variants.map((v) => (
                <tr key={v.label} className="border-t border-slate-200 dark:border-slate-800">
                  <td className="py-1.5 pr-6">{v.label}</td>
                  <td>{v.caught ? 'Caught the defect' : 'Missed'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {result.reference?.detail && (
          <details open>
            <summary className="cursor-pointer text-sm font-medium">Why your tests fail on the correct code</summary>
            <pre className="mt-2 max-h-80 overflow-auto rounded bg-slate-100 p-3 text-xs dark:bg-slate-950">{result.reference.detail}</pre>
          </details>
        )}
        {result.output && (
          <details>
            <summary className="cursor-pointer text-sm font-medium">Output</summary>
            <pre className="mt-2 max-h-80 overflow-auto rounded bg-slate-100 p-3 text-xs dark:bg-slate-950">{result.output}</pre>
          </details>
        )}
        {result.duration_ms !== undefined && <p className="text-xs text-slate-600 dark:text-slate-300">Ran in {result.duration_ms} ms.</p>}
      </div>
    </Card>
  )
}
