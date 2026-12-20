import { useEffect, useState } from 'react'
import Button, { LinkButton } from '../../components/Button'
import { INPUT, SelectField, TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { ApiError, api, type MyTool, type MyToolInput, type MyToolRunResult, type MyToolServer } from '../../lib/api'
import { formatBytes } from '../../lib/format'

const PRE = 'mt-1 max-h-96 overflow-auto rounded bg-slate-100 p-3 text-sm whitespace-pre-wrap dark:bg-slate-950'
const FRAME = 'h-[75vh] min-h-[28rem] w-full rounded-md border border-slate-200 bg-white dark:border-slate-800'
// Your tools keep their own scripts, storage, forms and downloads; they cannot reach the app's data
// because they are served from another port (another origin).
const SANDBOX =
  'allow-scripts allow-same-origin allow-forms allow-downloads allow-modals allow-popups allow-popups-to-escape-sandbox'

const message = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong.')

/** One of the user's own tools, shown the way its kind needs. */
export function MyToolPanel({ tool }: { tool: MyTool }) {
  return (
    <div className="space-y-4">
      {tool.description && <p className="text-slate-700 dark:text-slate-300">{tool.description}</p>}
      {tool.notes && <Notice title="Notes">{tool.notes}</Notice>}
      {tool.problems.length > 0 ? (
        <Notice tone="error" title="This tool cannot run yet">
          <ul className="list-disc pl-5">
            {tool.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p>Fix its qa-tool.json (or install what it needs), then reload this page.</p>
        </Notice>
      ) : tool.kind === 'page' && tool.page_url ? (
        <PagePanel tool={tool} url={tool.page_url} />
      ) : tool.kind === 'script' ? (
        <ScriptPanel key={tool.id} tool={tool} />
      ) : tool.kind === 'server' ? (
        <ServerPanel key={tool.id} tool={tool} />
      ) : null}
    </div>
  )
}

function PagePanel({ tool, url }: { tool: MyTool; url: string }) {
  return (
    <div className="space-y-2">
      <p className="text-sm">
        <a href={url} target="_blank" rel="noopener noreferrer">
          Open {tool.name} in its own window
        </a>
      </p>
      <iframe title={tool.name} src={url} sandbox={SANDBOX} className={FRAME} />
    </div>
  )
}

function initialValues(inputs: MyToolInput[]) {
  const v: Record<string, string> = {}
  for (const i of inputs) if (i.type !== 'file') v[i.id] = i.default ?? (i.type === 'select' && !i.optional ? (i.options[0] ?? '') : '')
  return v
}

function ScriptPanel({ tool }: { tool: MyTool }) {
  const [values, setValues] = useState(() => initialValues(tool.inputs))
  const [files, setFiles] = useState<Record<string, File | null>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<MyToolRunResult | null>(null)
  const [started, setStarted] = useState(0)
  const [now, setNow] = useState(0)

  useEffect(() => {
    if (!busy) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [busy])

  const missing = tool.inputs.filter((i) => !i.optional && (i.type === 'file' ? !files[i.id] : !values[i.id]?.trim()))

  const run = async () => {
    setError('')
    if (missing.length) {
      setError('Fill in: ' + missing.map((i) => i.label).join(', ') + '.')
      return
    }
    setBusy(true)
    setStarted(Date.now())
    setNow(Date.now())
    if (result) {
      // Only the latest run is kept; older ones are also removed after 7 days.
      api.deleteMyToolRun(result.run_id).catch(() => {})
      setResult(null)
    }
    try {
      const { run_id } = await api.createMyToolRun(tool.id)
      for (const i of tool.inputs) {
        const f = files[i.id]
        if (i.type === 'file' && f) await api.uploadMyToolInput(run_id, i.id, f)
      }
      setResult(await api.startMyToolRun(run_id, values))
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }

  const ok = result && result.exit_code === 0 && !result.timed_out
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        {tool.inputs.map((i) => (
          <InputField
            key={i.id}
            input={i}
            value={values[i.id] ?? ''}
            onValue={(v) => setValues((s) => ({ ...s, [i.id]: v }))}
            onFile={(f) => setFiles((s) => ({ ...s, [i.id]: f }))}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={run} disabled={busy}>
          {busy ? 'Running…' : `Run ${tool.name}`}
        </Button>
        {busy && (
          <p role="status" className="text-sm">
            Running for {Math.max(0, Math.round((now - started) / 1000))} s. Large inputs can take minutes.
          </p>
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {result && (
        <section aria-label="Run result" className="space-y-3">
          <Notice tone={ok ? 'good' : 'error'} title={ok ? 'Finished' : result.timed_out ? 'Stopped: took too long' : 'The tool reported an error'}>
            Exit code {result.exit_code ?? 'none'} · {(result.duration_ms / 1000).toFixed(1)} s ·{' '}
            {result.outputs.length === 1 ? '1 output file' : `${result.outputs.length} output files`}
          </Notice>
          {result.outputs.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold">Output files</h3>
              <ul className="mt-1 space-y-1 text-sm">
                {result.outputs.map((o) => (
                  <li key={o.path}>
                    <a href={api.myToolOutputUrl(result.run_id, o.path)} download>
                      {o.path}
                    </a>{' '}
                    <span className="text-slate-600 dark:text-slate-300">({formatBytes(o.size_bytes)})</span>
                  </li>
                ))}
              </ul>
              {result.outputs.length > 1 && (
                <div className="mt-2">
                  <LinkButton href={api.myToolZipUrl(result.run_id)}>Download all as zip</LinkButton>
                </div>
              )}
            </div>
          )}
          {result.stdout && <Output label="Program output" text={result.stdout} />}
          {result.stderr && <Output label="Messages and errors" text={result.stderr} />}
        </section>
      )}
    </div>
  )
}

function Output({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <h3 className="text-sm font-semibold">{label}</h3>
      <pre aria-label={label} tabIndex={0} className={PRE}>
        {text}
      </pre>
    </div>
  )
}

function InputField({
  input,
  value,
  onValue,
  onFile,
}: {
  input: MyToolInput
  value: string
  onValue: (v: string) => void
  onFile: (f: File | null) => void
}) {
  const label = input.label + (input.optional ? ' (optional)' : '')
  if (input.type === 'file') {
    const id = `my-input-${input.id}`
    return (
      <div>
        <label htmlFor={id} className="block text-sm font-medium text-slate-800 dark:text-slate-200">
          {label}
        </label>
        <input
          id={id}
          type="file"
          accept={input.accept ?? undefined}
          aria-describedby={input.help ? `${id}-help` : undefined}
          onChange={(e) => onFile(e.target.files?.[0] ?? null)}
          className={INPUT}
        />
        {input.help && (
          <p id={`${id}-help`} className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {input.help}
          </p>
        )}
      </div>
    )
  }
  if (input.type === 'select') {
    const opts = input.options.map((o) => ({ value: o, label: o }))
    return (
      <SelectField label={label} value={value} onChange={onValue} options={input.optional ? [{ value: '', label: '(none)' }, ...opts] : opts} />
    )
  }
  return (
    <TextField
      label={label}
      value={value}
      onChange={onValue}
      help={
        input.type === 'folder'
          ? (input.help ? input.help + ' ' : '') + 'Type the full path of a folder on this computer, e.g. /home/you/Downloads/batch.'
          : input.help || undefined
      }
      placeholder={input.type === 'number' ? 'A whole number' : undefined}
    />
  )
}

function ServerPanel({ tool }: { tool: MyTool }) {
  const [status, setStatus] = useState<MyToolServer | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api.myToolServer(tool.id).then(setStatus, (e) => setError(message(e)))
  }, [tool.id])

  const act = async (fn: (id: string) => Promise<MyToolServer>) => {
    setBusy(true)
    setError('')
    try {
      setStatus(await fn(tool.id))
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <p role="status" className="text-sm">
          {status === null
            ? 'Checking…'
            : status.running
              ? status.started_here
                ? `Running on port ${tool.port}.`
                : `Already running on port ${tool.port} (started outside QA Companion).`
              : `Not running. It will use port ${tool.port}.`}
        </p>
        {status && !status.running && (
          <Button onClick={() => act(api.startMyToolServer)} disabled={busy}>
            {busy ? 'Starting…' : 'Start'}
          </Button>
        )}
        {status?.running && status.started_here && (
          <Button variant="secondary" onClick={() => act(api.stopMyToolServer)} disabled={busy}>
            Stop
          </Button>
        )}
      </div>
      {error && (
        <Notice tone="error" title="It did not start">
          <pre tabIndex={0} className="max-h-64 overflow-auto whitespace-pre-wrap">
            {error}
          </pre>
        </Notice>
      )}
      {status?.running && (
        <div className="space-y-2">
          <p className="text-sm">
            <a href={status.url} target="_blank" rel="noopener noreferrer">
              Open {tool.name} in its own window
            </a>
          </p>
          <iframe title={tool.name} src={status.url} sandbox={SANDBOX} className={FRAME} />
        </div>
      )}
    </div>
  )
}

/** Shown when "How to add your own tools" is chosen, or when there are none yet. */
export function MyToolsHelp({ folder }: { folder: string }) {
  return (
    <div className="space-y-3 text-[0.9375rem]">
      <p>
        Put each of your tools in its own folder inside <code>{folder}</code>, with a small <code>qa-tool.json</code> file that
        says how to open or run it. They stay on this computer: that folder is not part of the QA Companion code and is
        never uploaded.
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong>page</strong>: an HTML tool. It opens here, unchanged, and keeps its own saved settings.
        </li>
        <li>
          <strong>script</strong>: a command-line program. QA Companion builds a form from its inputs, runs it, and lets you
          download what it writes.
        </li>
        <li>
          <strong>server</strong>: a tool with its own local web server (for example PHP or FastAPI). Start and stop it here.
        </li>
      </ul>
      <p>
        The format and examples are in <code>docs/MY_TOOLS.md</code>. After adding or changing a tool, reload this page.
      </p>
    </div>
  )
}
