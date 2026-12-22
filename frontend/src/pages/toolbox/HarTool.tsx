// HAR analyser: failed, slow and repeated requests from a DevTools recording, copied into a ticket with secrets hidden.
import { useMemo, useState } from 'react'
import Button from '../../components/Button'
import { TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import {
  cleanHar,
  entryForTicket,
  filterEntries,
  hideBody,
  hideHeader,
  hidePath,
  hideUrl,
  isFailed,
  parseHar,
  showBytes,
  showMs,
  summarize,
  type HarEntry,
  type HarFile,
  type HarFilter,
} from '../../lib/har'
import { toCsv } from '../../lib/tools'
import { downloadBlob } from '../../lib/toolsPro'
import { Check, Choice, CopyButton, Facts, FileButton, PRE, ROW, TD, TH } from './kit'

const MAX_ROWS = 1000
const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`

function curlOf(e: HarEntry, hide: boolean): string {
  const parts = [`curl -X ${e.method} ${quote(hideUrl(e.url, hide))}`]
  for (const h of e.requestHeaders) {
    if (h.name.startsWith(':') || /^(content-length|accept-encoding|connection|host)$/i.test(h.name)) continue
    const x = hideHeader(h, hide)
    parts.push(`-H ${quote(`${x.name}: ${x.value}`)}`)
  }
  if (e.requestBody) parts.push(`--data-raw ${quote(hideBody(e.requestBody, hide))}`)
  return parts.join(' \\\n  ')
}

function statusClass(e: HarEntry) {
  if (e.status >= 500 || e.status === 0) return 'font-medium text-red-700 dark:text-red-300'
  if (e.status >= 400) return 'font-medium text-amber-800 dark:text-amber-300'
  return ''
}

function Headers({ caption, items, hide }: { caption: string; items: { name: string; value: string }[]; hide: boolean }) {
  if (!items.length) return null
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="pb-1 text-left font-medium">{caption}</caption>
        <tbody>
          {items.map((h, i) => {
            const x = hideHeader(h, hide)
            return (
              <tr key={i} className={ROW}>
                <th scope="row" className={TD + ' w-1/4 text-left font-mono font-normal break-all text-slate-700 dark:text-slate-300'}>
                  {x.name}
                </th>
                <td className={TD + ' font-mono break-all'}>{x.value}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Detail({ e, hide }: { e: HarEntry; hide: boolean }) {
  const reqBody = hideBody(e.requestBody, hide)
  const resBody = e.responseBase64 ? '' : hideBody(e.responseBody, hide)
  return (
    <section aria-label="Selected request" className="space-y-3 rounded-md border border-slate-200 p-3 dark:border-slate-800">
      <h4 className="font-mono text-sm font-semibold break-all">
        {e.method} {hideUrl(e.url, hide)}
      </h4>
      <Facts
        items={[
          e.status === 0 ? 'No response (blocked, cancelled or network error)' : `${e.status} ${e.statusText}`.trim(),
          showMs(e.timeMs),
          showBytes(e.size),
          e.mime,
          e.type && `type ${e.type}`,
          e.serverIp && `server ${e.serverIp}`,
          e.sameCount > 1 && `sent ${e.sameCount} times`,
        ]}
      />
      <div className="flex flex-wrap gap-2">
        <CopyButton text={entryForTicket(e, hide)} label="Copy for ticket" />
        <CopyButton text={curlOf(e, hide)} label="Copy as cURL" />
      </div>
      {e.timings.length > 0 && (
        <p className="text-sm">
          Timing: {e.timings.filter((t) => t.ms > 0).map((t) => `${t.name} ${showMs(t.ms)}`).join(' · ') || 'all 0 ms'}
          {e.timings.find((t) => t.name === 'wait' && t.ms > 0.8 * e.timeMs && e.timeMs > 500) && ' (most of the time was waiting for the server)'}
        </p>
      )}
      <Headers caption="Query parameters" items={e.query} hide={hide} />
      <Headers caption="Request headers" items={e.requestHeaders} hide={hide} />
      {reqBody && (
        <div>
          <span className="font-medium">Request body</span>
          <pre className={PRE + ' whitespace-pre-wrap break-all'} tabIndex={0}>
            {reqBody.slice(0, 20_000)}
          </pre>
        </div>
      )}
      <Headers caption="Response headers" items={e.responseHeaders} hide={hide} />
      <div>
        <span className="font-medium">Response body</span>
        {e.responseBase64 ? (
          <p className="text-sm">Binary ({e.mime || 'unknown type'}), not shown.</p>
        ) : resBody ? (
          <pre className={PRE + ' whitespace-pre-wrap break-all'} tabIndex={0}>
            {resBody.slice(0, 20_000)}
            {resBody.length > 20_000 && `\n… (first 20000 of ${resBody.length} characters)`}
          </pre>
        ) : (
          <p className="text-sm">Not saved in this HAR (Chrome leaves out some bodies, e.g. for redirects or very large responses).</p>
        )}
      </div>
    </section>
  )
}

export default function HarTool() {
  const [raw, setRaw] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [har, setHar] = useState<HarFile | null>(null)
  const [filter, setFilter] = useState<HarFilter>('failed')
  const [slow, setSlow] = useState('1000')
  const [search, setSearch] = useState('')
  const [hide, setHide] = useState(true)
  const [dropBodies, setDropBodies] = useState(true)
  const [picked, setPicked] = useState<number | null>(null)

  const load = (text: string, fileName: string) => {
    const r = parseHar(text)
    setPicked(null)
    if (!r.ok) {
      setHar(null)
      setError(r.error)
      return
    }
    setError('')
    setRaw(text)
    setName(fileName)
    setHar(r.value)
    setFilter(r.value.entries.some(isFailed) ? 'failed' : 'all')
  }

  const slowMs = /^\d+$/.test(slow.trim()) ? Number(slow) : 1000
  const summary = useMemo(() => (har ? summarize(har.entries, slowMs) : null), [har, slowMs])
  const shown = useMemo(() => (har ? filterEntries(har.entries, filter, slowMs, search) : []), [har, filter, slowMs, search])
  const sel = har && picked !== null ? har.entries[picked] : null

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-700 dark:text-slate-300">
        In Chrome: DevTools (F12) → Network → reproduce the problem → right-click the list → <em>Save all as HAR</em>. Then load the file here.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <FileButton label="Load HAR file" accept=".har,.json,application/json" maxBytes={200 * 1024 * 1024} onText={load} onError={setError} />
        {har && (
          <span className="text-sm">
            {name} · {har.creator || 'unknown browser'}
          </span>
        )}
      </div>
      <Notice tone="warn">
        A HAR file contains cookies, tokens and every response, including patient data shown on screen. Never attach the raw file to a ticket: copy single requests below, or
        download a cleaned copy.
      </Notice>
      {error && <Notice tone="error">{error}</Notice>}

      {har && summary && (
        <>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6" aria-label="Recording summary">
            {(
              [
                ['Requests', String(summary.requests)],
                ['Failed', `${summary.failed}`],
                ['Server errors (5xx)', String(summary.serverErrors)],
                ['No response', String(summary.noResponse)],
                [`Slow (≥ ${showMs(slowMs)})`, String(summary.slow)],
                ['Sent more than once', String(summary.repeated)],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="rounded-md border border-slate-200 px-3 py-2 dark:border-slate-800">
                <dt className="text-xs text-slate-600 dark:text-slate-300">{k}</dt>
                <dd className="text-xl font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <Facts
            items={[
              `${showBytes(summary.bytes)} received`,
              summary.spanMs > 0 && `recording spans ${showMs(summary.spanMs)}`,
              `hosts: ${summary.hosts.slice(0, 5).map((h) => `${h.host} (${h.count})`).join(', ')}${summary.hosts.length > 5 ? ` and ${summary.hosts.length - 5} more` : ''}`,
            ]}
          />

          <div className="flex flex-wrap items-end gap-4">
            <Choice
              legend="Show"
              value={filter}
              onChange={(v) => (setFilter(v), setPicked(null))}
              options={[
                { value: 'failed', label: `Failed (${summary.failed})` },
                { value: 'slow', label: `Slow (${summary.slow})` },
                { value: 'repeated', label: `Repeated (${summary.repeated})` },
                { value: 'api', label: 'API calls' },
                { value: 'all', label: `All (${summary.requests})` },
              ]}
            />
            <div className="w-32">
              <TextField label="Slow from (ms)" value={slow} onChange={setSlow} />
            </div>
            <div className="w-64">
              <TextField label="Search URL, status or body" value={search} onChange={setSearch} />
            </div>
          </div>
          <Check label="Hide tokens, cookies and passwords" checked={hide} onChange={setHide} />

          {shown.length === 0 ? (
            <p className="text-sm">No requests match.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Requests</caption>
                <thead>
                  <tr>
                    <th className={TH}>#</th>
                    <th className={TH}>Method</th>
                    <th className={TH}>Status</th>
                    <th className={TH}>Request</th>
                    <th className={TH}>Type</th>
                    <th className={TH + ' text-right'}>Size</th>
                    <th className={TH + ' text-right'}>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.slice(0, MAX_ROWS).map((e) => (
                    <tr key={e.index} className={ROW + (picked === e.index ? ' bg-slate-100 dark:bg-slate-800' : '')}>
                      <td className={TD + ' tabular-nums'}>{e.index + 1}</td>
                      <td className={TD + ' font-mono'}>{e.method}</td>
                      <td className={TD + ' ' + statusClass(e)}>{e.status === 0 ? 'none' : e.status}</td>
                      <td className={TD + ' max-w-[36rem]'}>
                        <button
                          type="button"
                          className="text-left font-mono break-all text-accent-700 underline decoration-1 underline-offset-2 dark:text-accent-300"
                          aria-pressed={picked === e.index}
                          onClick={() => setPicked(picked === e.index ? null : e.index)}
                        >
                          {hidePath(e, hide)}
                        </button>
                        <span className="block text-xs text-slate-600 dark:text-slate-300">
                          {e.host}
                          {e.sameCount > 1 && ` · sent ${e.sameCount}×`}
                        </span>
                      </td>
                      <td className={TD}>{e.type || e.mime || '—'}</td>
                      <td className={TD + ' text-right tabular-nums'}>{showBytes(e.size)}</td>
                      <td className={TD + ' text-right tabular-nums ' + (e.timeMs >= slowMs ? 'font-medium text-amber-800 dark:text-amber-300' : '')}>{showMs(e.timeMs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {shown.length > MAX_ROWS && <p className="text-sm">Showing the first {MAX_ROWS} of {shown.length}. Narrow the search to see the rest.</p>}
            </div>
          )}
          {sel ? <Detail e={sel} hide={hide} /> : shown.length > 0 && <p className="text-sm text-slate-600 dark:text-slate-300">Select a request to see its headers and bodies.</p>}

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <Button
              variant="secondary"
              className="px-2 py-1"
              onClick={() =>
                downloadBlob(
                  'requests.csv',
                  toCsv([
                    ['#', 'Method', 'Status', 'URL', 'Type', 'Bytes', 'Time ms', 'Sent times', 'Started'],
                    ...shown.map((e) => [e.index + 1, e.method, e.status, hideUrl(e.url, hide), e.type || e.mime, e.size, Math.round(e.timeMs), e.sameCount, e.startedIso]),
                  ]),
                  'text/csv',
                )
              }
            >
              Download shown as CSV
            </Button>
            <Button
              variant="secondary"
              className="px-2 py-1"
              onClick={() => downloadBlob(name.replace(/\.(har|json)$/i, '') + '-cleaned.har', cleanHar(raw, dropBodies), 'application/json')}
            >
              Download cleaned HAR
            </Button>
            <Check label="Remove response bodies from the cleaned HAR" checked={dropBodies} onChange={setDropBodies} />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            The cleaned HAR hides authorization and cookie headers, cookies, secret query and form values and secret JSON keys. It cannot recognise every secret or every
            piece of personal data in bodies: open it and check before sharing.
          </p>
        </>
      )}
    </div>
  )
}
