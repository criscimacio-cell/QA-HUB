import { useEffect, useMemo, useState } from 'react'
import Button from '../../components/Button'
import { TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { copyText } from '../../lib/format'
import {
  HTTP_STATUSES,
  base64Decode,
  base64Encode,
  compareJson,
  decodeJwt,
  diffLines,
  formatJson,
  formatXml,
  csvHasUnclosedQuote,
  parseCsv,
  sha256Hex,
  syntheticPatients,
  testRegex,
  toCsv,
  urlDecode,
  type Result,
} from '../../lib/tools'

export function Output({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="font-medium">{label}</span>
        <Button
          variant="secondary"
          className="px-2 py-1"
          onClick={async () => {
            await copyText(value)
            setCopied(true)
          }}
        >
          {copied ? 'Copied' : `Copy ${label.toLowerCase()}`}
        </Button>
      </div>
      <pre aria-label={label} className="mt-1 max-h-96 overflow-auto rounded bg-slate-100 p-3 text-sm dark:bg-slate-950">
        {value}
      </pre>
    </div>
  )
}

function ResultView({ result, label = 'Result' }: { result: Result<string> | null; label?: string }) {
  if (!result) return null
  if (!result.ok) return <Notice tone="error">{result.error}</Notice>
  return <Output label={label} value={result.value} />
}

export function JsonTool() {
  const [text, setText] = useState('')
  const [result, setResult] = useState<Result<string> | null>(null)
  return (
    <div className="space-y-3">
      <TextField label="JSON" value={text} onChange={setText} multiline rows={8} />
      <div className="flex gap-2">
        <Button onClick={() => setResult(formatJson(text, 2))}>Format</Button>
        <Button variant="secondary" onClick={() => setResult(formatJson(text, 'minify'))}>
          Minify
        </Button>
      </div>
      {result?.ok && <Notice tone="good">Valid JSON.</Notice>}
      <ResultView result={result} />
    </div>
  )
}

export function JsonCompareTool() {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [out, setOut] = useState<Result<ReturnType<typeof compareJson>> | null>(null)
  const run = () => {
    try {
      setOut({ ok: true, value: compareJson(JSON.parse(a), JSON.parse(b)) })
    } catch {
      const bad = formatJson(a).ok ? 'Right' : 'Left'
      setOut({ ok: false, error: `${bad} side is not valid JSON.` })
    }
  }
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        <TextField label="Left (e.g. expected)" value={a} onChange={setA} multiline rows={8} />
        <TextField label="Right (e.g. actual)" value={b} onChange={setB} multiline rows={8} />
      </div>
      <Button onClick={run}>Compare</Button>
      {out && !out.ok && <Notice tone="error">{out.error}</Notice>}
      {out?.ok && out.value.length === 0 && <Notice tone="good">No differences (key order ignored).</Notice>}
      {out?.ok && out.value.length > 0 && (
        <table className="w-full text-left text-sm">
          <caption className="text-left font-medium">{out.value.length} differences</caption>
          <thead>
            <tr>
              <th scope="col">Path</th>
              <th scope="col">Change</th>
              <th scope="col">Left</th>
              <th scope="col">Right</th>
            </tr>
          </thead>
          <tbody>
            {out.value.map((d) => (
              <tr key={d.path + d.kind} className="border-t border-slate-200 dark:border-slate-800">
                <td className="font-mono">{d.path}</td>
                <td>{d.kind}</td>
                <td className="font-mono">{d.left === undefined ? '' : JSON.stringify(d.left)}</td>
                <td className="font-mono">{d.right === undefined ? '' : JSON.stringify(d.right)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

export function XmlTool() {
  const [text, setText] = useState('')
  const [result, setResult] = useState<Result<string> | null>(null)
  return (
    <div className="space-y-3">
      <TextField label="XML" value={text} onChange={setText} multiline rows={8} />
      <Button onClick={() => setResult(formatXml(text))}>Format</Button>
      <ResultView result={result} />
    </div>
  )
}

export function JwtTool() {
  const [text, setText] = useState('')
  const result = useMemo(() => (text.trim() ? decodeJwt(text) : null), [text])
  return (
    <div className="space-y-3">
      <TextField label="Token" value={text} onChange={setText} multiline rows={4} help="Use test tokens. Real tokens are secrets." />
      <Notice tone="warn">Decoding only. The signature is NOT verified, so the content may have been changed.</Notice>
      {result && !result.ok && <Notice tone="error">{result.error}</Notice>}
      {result?.ok && (
        <>
          {result.value.times.map((t) => (
            <p key={t.claim}>
              <strong>{t.claim}</strong>: {t.value} UTC {t.claim === 'exp' && (t.past ? '(expired)' : '(not expired yet)')}
            </p>
          ))}
          <Output label="Header" value={JSON.stringify(result.value.header, null, 2)} />
          <Output label="Payload" value={JSON.stringify(result.value.payload, null, 2)} />
        </>
      )}
    </div>
  )
}

export function Base64Tool() {
  const [text, setText] = useState('')
  const [result, setResult] = useState<Result<string> | null>(null)
  return (
    <div className="space-y-3">
      <TextField label="Text" value={text} onChange={setText} multiline rows={5} />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setResult({ ok: true, value: base64Encode(text) })}>Base64 encode</Button>
        <Button variant="secondary" onClick={() => setResult(base64Decode(text))}>
          Base64 decode
        </Button>
        <Button variant="secondary" onClick={() => setResult({ ok: true, value: encodeURIComponent(text) })}>
          URL encode
        </Button>
        <Button variant="secondary" onClick={() => setResult(urlDecode(text))}>
          URL decode
        </Button>
      </div>
      <ResultView result={result} />
    </div>
  )
}

export function RegexTool() {
  const [pattern, setPattern] = useState('')
  const [flags, setFlags] = useState('')
  const [text, setText] = useState('')
  const result = useMemo(() => (pattern ? testRegex(pattern, flags.replace(/[^dgimsuy]/g, ''), text) : null), [pattern, flags, text])
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-[1fr_8rem]">
        <TextField label="Pattern" value={pattern} onChange={setPattern} placeholder="e.g. ^TEST-\d{5}$" />
        <TextField label="Flags" value={flags} onChange={setFlags} help="i, m, s, u" />
      </div>
      <TextField label="Test text" value={text} onChange={setText} multiline rows={5} />
      {result && !result.ok && <Notice tone="error">{result.error}</Notice>}
      {result?.ok && (
        <div aria-live="polite">
          <p className="font-medium">{result.value.length} matches</p>
          <ol className="list-decimal pl-6 font-mono text-sm">
            {result.value.slice(0, 200).map((m, i) => (
              <li key={i}>
                at {m.index}: “{m.text}”{m.groups.length > 0 && ` groups: ${m.groups.map((g) => JSON.stringify(g ?? null)).join(', ')}`}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

export function DiffTool() {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [out, setOut] = useState<ReturnType<typeof diffLines> | null>(null)
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        <TextField label="Before" value={a} onChange={setA} multiline rows={8} />
        <TextField label="After" value={b} onChange={setB} multiline rows={8} />
      </div>
      <Button onClick={() => setOut(diffLines(a, b))}>Compare</Button>
      {out && !out.ok && <Notice tone="error">{out.error}</Notice>}
      {out?.ok && (
        <pre aria-label="Differences" className="max-h-96 overflow-auto rounded bg-slate-100 p-3 text-sm dark:bg-slate-950">
          {out.value.map((l, i) => (
            <div
              key={i}
              className={
                l.kind === 'added'
                  ? 'bg-emerald-100 dark:bg-emerald-950'
                  : l.kind === 'removed'
                    ? 'bg-red-100 dark:bg-red-950'
                    : ''
              }
            >
              {l.kind === 'added' ? '+ ' : l.kind === 'removed' ? '- ' : '  '}
              {l.text}
            </div>
          ))}
        </pre>
      )}
    </div>
  )
}

export function SyntheticTool() {
  const [count, setCount] = useState('20')
  const [seed, setSeed] = useState('1')
  const rows = useMemo(() => syntheticPatients(Number(count) || 1, Number(seed) || 1), [count, seed])
  const csv = toCsv([Object.keys(rows[0]), ...rows.map((r) => Object.values(r))])
  return (
    <div className="space-y-3">
      <Notice>
        Invented test patients (names start with “Test Patient”, IDs with TEST-). The first rows are edge cases: a leap-day
        birth date, an apostrophe and accent in the name, no plan, and a birth date of today.
      </Notice>
      <div className="grid max-w-md grid-cols-2 gap-3">
        <TextField label="How many (max 1000)" value={count} onChange={setCount} />
        <TextField label="Seed" value={seed} onChange={setSeed} help="Same seed, same data." />
      </div>
      <Output label="CSV" value={csv} />
    </div>
  )
}

export function CsvTool() {
  const [text, setText] = useState('')
  const rows = useMemo(() => parseCsv(text).slice(0, 501), [text])
  return (
    <div className="space-y-3">
      <TextField label="CSV text" value={text} onChange={setText} multiline rows={6} />
      {csvHasUnclosedQuote(text) && (
        <Notice tone="warn">A quote (&quot;) is opened but never closed, so everything after it is read as one cell.</Notice>
      )}
      {rows.length > 0 && (
        <div className="overflow-auto">
          <table className="text-left text-sm">
            <caption className="text-left font-medium">
              {rows.length - 1} data {rows.length - 1 === 1 ? 'row' : 'rows'}{rows.length > 500 ? ' (first 500 shown)' : ''}
            </caption>
            <thead>
              <tr>
                {rows[0].map((h, i) => (
                  <th key={i} scope="col" className="pr-4">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(1).map((r, i) => (
                <tr key={i} className="border-t border-slate-200 dark:border-slate-800">
                  {r.map((c, j) => (
                    <td key={j} className="pr-4">
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function HashTool() {
  const [text, setText] = useState('')
  const [hash, setHash] = useState('')
  useEffect(() => {
    let live = true
    sha256Hex(text).then((h) => live && setHash(h))
    return () => {
      live = false
    }
  }, [text])
  return (
    <div className="space-y-3">
      <TextField label="Text" value={text} onChange={setText} multiline rows={4} />
      <Output label="SHA-256" value={hash} />
    </div>
  )
}

export function HttpStatusTool() {
  const [q, setQ] = useState('')
  const rows = HTTP_STATUSES.filter((s) => `${s.code} ${s.name} ${s.meaning}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="space-y-3">
      <TextField label="Filter" value={q} onChange={setQ} />
      <table className="w-full text-left text-sm">
        <thead>
          <tr>
            <th scope="col">Code</th>
            <th scope="col">Name</th>
            <th scope="col">What it usually means</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.code} className="border-t border-slate-200 dark:border-slate-800">
              <td className="pr-3 font-mono">{s.code}</td>
              <td className="pr-3">{s.name}</td>
              <td>{s.meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
