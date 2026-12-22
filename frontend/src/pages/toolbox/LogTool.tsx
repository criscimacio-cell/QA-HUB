// Log viewer: filter a pasted or loaded log by level, text and time; stack traces stay together; secrets hidden.
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react'
import Button from '../../components/Button'
import { TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { entryText, filterLog, LEVELS, maskSecrets, parseLog, parseWhen, topProblems, type Level, type LogEntry } from '../../lib/logView'
import { downloadBlob } from '../../lib/toolsPro'
import { Check, CopyButton, FileButton } from './kit'

const MAX_SHOWN = 2000

const SAMPLE = `2026-12-19 08:00:01,120 INFO  [http-1] GET /claims/C-1001 200 34ms
2026-12-19 08:00:02,301 WARN  [http-2] Slow query on claims (1830 ms)
2026-12-19 08:00:03,455 ERROR [http-3] Price lookup failed for claim C-1002 request=7f3a9c
java.lang.NullPointerException: price is null
\tat app.PriceService.lookup(PriceService.java:42)
\tat app.ClaimController.submit(ClaimController.java:88)
2026-12-19 08:00:04,010 INFO  [http-4] POST /login user=test.user password=Secret123
2026-12-19 08:00:05,777 ERROR [http-5] Price lookup failed for claim C-1003 request=91bd02
java.lang.NullPointerException: price is null
\tat app.PriceService.lookup(PriceService.java:42)
2026-12-19 08:00:06,002 DEBUG [http-6] Authorization: Bearer abcdef123456`

const LEVEL_STYLE: Record<string, string> = {
  FATAL: 'bg-red-700 text-white',
  ERROR: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-100',
  WARN: 'bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100',
  INFO: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100',
  DEBUG: 'bg-slate-50 text-slate-700 dark:bg-slate-900 dark:text-slate-300',
  TRACE: 'bg-slate-50 text-slate-700 dark:bg-slate-900 dark:text-slate-300',
  '': 'bg-slate-50 text-slate-700 dark:bg-slate-900 dark:text-slate-300',
}

function highlight(text: string, q: string, regex: boolean): ReactNode {
  if (!q.trim()) return text
  let re: RegExp
  try {
    re = new RegExp(regex ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
  } catch {
    return text
  }
  const out: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(re)) {
    if (!m[0]) break
    out.push(text.slice(last, m.index), <mark key={m.index}>{m[0]}</mark>)
    last = m.index! + m[0].length
  }
  out.push(text.slice(last))
  return out
}

function Entry({ e, hide, q, regex }: { e: LogEntry; hide: boolean; q: string; regex: boolean }) {
  const msg = hide ? maskSecrets(e.message) : e.message
  return (
    <li className="border-t border-slate-200 py-1 dark:border-slate-800">
      <div className="flex gap-2">
        <span className="w-12 shrink-0 text-right text-xs text-slate-600 tabular-nums dark:text-slate-300" title="Line number">
          {e.line}
        </span>
        <span className={'h-fit w-14 shrink-0 rounded px-1 text-center text-xs font-semibold ' + LEVEL_STYLE[e.level]}>{e.level || '—'}</span>
        <span className="min-w-0 font-mono text-[0.8125rem] break-all whitespace-pre-wrap">{highlight(msg, q, regex)}</span>
      </div>
      {e.more.length > 0 && (
        <details className="mt-1 ml-[4.5rem]" open={e.level === 'ERROR' || e.level === 'FATAL'}>
          <summary className="cursor-pointer text-xs text-slate-700 dark:text-slate-300">{e.more.length} more lines</summary>
          <pre className="mt-1 overflow-x-auto rounded bg-slate-100 p-2 text-[0.8125rem] dark:bg-slate-950" tabIndex={0}>
            {highlight((hide ? e.more.map(maskSecrets) : e.more).join('\n'), q, regex)}
          </pre>
        </details>
      )}
    </li>
  )
}

export default function LogTool() {
  const [text, setText] = useState(SAMPLE)
  const [error, setError] = useState('')
  const [levels, setLevels] = useState<Set<Level>>(new Set([...LEVELS, '']))
  const [search, setSearch] = useState('')
  const [regex, setRegex] = useState(false)
  const [onlyTraces, setOnlyTraces] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [hide, setHide] = useState(true)

  const live = useDeferredValue(text)
  const entries = useMemo(() => parseLog(live), [live])
  const counts = useMemo(() => {
    const c = new Map<Level, number>()
    for (const e of entries) c.set(e.level, (c.get(e.level) ?? 0) + 1)
    return c
  }, [entries])
  const fromMs = parseWhen(from)
  const toMs = parseWhen(to)
  const q = useDeferredValue(search)
  const { shown, error: filterError } = useMemo(
    () => filterLog(entries, { levels, search: q, regex, onlyTraces, from: fromMs === 'bad' ? null : fromMs, to: toMs === 'bad' ? null : toMs }),
    [entries, levels, q, regex, onlyTraces, fromMs, toMs],
  )
  const top = useMemo(() => topProblems(entries), [entries])
  const timed = entries.filter((e) => e.time !== null)
  const present: Level[] = [...LEVELS, ''].filter((l) => counts.has(l as Level)) as Level[]

  const setOnly = (l: Level) => setLevels(new Set([l]))
  const toggle = (l: Level) => {
    const n = new Set(levels)
    if (n.has(l)) n.delete(l)
    else n.add(l)
    setLevels(n)
  }
  const shownText = shown.map((e) => entryText(e, hide)).join('\n')

  return (
    <div className="space-y-4">
      <TextField label="Log text" value={text} onChange={setText} multiline rows={8} />
      <div className="flex flex-wrap gap-2">
        <FileButton label="Load log file" accept=".log,.txt,.json,.out,text/*" maxBytes={50 * 1024 * 1024} onText={(t) => (setText(t), setError(''))} onError={setError} />
        <Button variant="secondary" className="px-2 py-1" onClick={() => setText('')}>
          Clear
        </Button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}

      {entries.length > 0 && (
        <>
          <p className="text-sm">
            {entries.length} entries from {live.split('\n').length} lines
            {timed.length > 0 &&
              ` · ${new Date(Math.min(...timed.map((e) => e.time!))).toLocaleString()} to ${new Date(Math.max(...timed.map((e) => e.time!))).toLocaleString()} (this computer's time)`}
          </p>

          <fieldset>
            <legend className="text-sm font-medium">Levels</legend>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
              {present.map((l) => (
                <span key={l || 'none'} className="inline-flex items-center gap-1">
                  <Check label={`${l || 'No level'} (${counts.get(l)})`} checked={levels.has(l)} onChange={() => toggle(l)} />
                  <button type="button" className="text-xs underline" onClick={() => setOnly(l)} aria-label={`Show only ${l || 'no level'}`}>
                    only
                  </button>
                </span>
              ))}
              <button type="button" className="text-xs underline" onClick={() => setLevels(new Set([...LEVELS, '']))}>
                all levels
              </button>
            </div>
          </fieldset>
          <div className="flex flex-wrap items-end gap-4">
            <div className="w-72">
              <TextField label="Search (e.g. a claim or request ID)" value={search} onChange={setSearch} error={filterError || undefined} />
            </div>
            <div className="w-48">
              <TextField label="From" value={from} onChange={setFrom} placeholder="2026-12-19 08:00" error={fromMs === 'bad' ? 'YYYY-MM-DD HH:MM' : undefined} />
            </div>
            <div className="w-48">
              <TextField label="To" value={to} onChange={setTo} placeholder="2026-12-19 09:00" error={toMs === 'bad' ? 'YYYY-MM-DD HH:MM' : undefined} />
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <Check label="Search is a regular expression" checked={regex} onChange={setRegex} />
            <Check label="Only entries with a stack trace" checked={onlyTraces} onChange={setOnlyTraces} />
            <Check label="Hide passwords and tokens" checked={hide} onChange={setHide} />
          </div>

          {top.length > 0 && (
            <section aria-label="Most repeated problems" className="space-y-1">
              <h3 className="font-semibold">Most repeated errors and warnings</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">Numbers and IDs are ignored, so the same error from different requests counts together.</p>
              <ol className="space-y-1 text-sm">
                {top.map((t) => (
                  <li key={t.signature} className="flex flex-wrap items-baseline gap-2">
                    <strong className="tabular-nums">{t.count}×</strong>
                    <span className={'rounded px-1 text-xs font-semibold ' + LEVEL_STYLE[t.level]}>{t.level}</span>
                    <button type="button" className="min-w-0 text-left font-mono break-all underline decoration-1 underline-offset-2" onClick={() => setSearch(t.first.message.slice(t.first.timeText.length).trim().slice(0, 60))}>
                      {hide ? maskSecrets(t.signature) : t.signature}
                    </button>
                    <span className="text-xs text-slate-600 dark:text-slate-300">first at line {t.first.line}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">
              Showing {Math.min(shown.length, MAX_SHOWN)} of {shown.length} matching entries
            </span>
            <CopyButton text={shownText} label="Copy shown entries" />
            <Button variant="secondary" className="px-2 py-1" onClick={() => downloadBlob('filtered.log', shownText + '\n', 'text/plain')}>
              Download shown as .log
            </Button>
          </div>
          {shown.length === 0 ? (
            <p className="text-sm">No entries match.</p>
          ) : (
            <ol aria-label="Log entries" className="max-h-[40rem] overflow-auto rounded-md border border-slate-200 px-2 dark:border-slate-800" tabIndex={0}>
              {shown.slice(0, MAX_SHOWN).map((e) => (
                <Entry key={e.line} e={e} hide={hide} q={q} regex={regex} />
              ))}
            </ol>
          )}
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Times without a time zone in the log are read as this computer's local time. Hiding catches common patterns (password=, tokens, Bearer, JWTs), not every
            secret: check before you paste a log into a ticket.
          </p>
        </>
      )}
    </div>
  )
}
