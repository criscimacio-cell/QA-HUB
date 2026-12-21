import { useMemo, useState } from 'react'
import Button from '../../components/Button'
import { SelectField, TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { formatBytes } from '../../lib/format'
import { toCsv } from '../../lib/tools'
import {
  childPath,
  compareJsonWith,
  differencesAsText,
  downloadBlob,
  escapeJsonString,
  jsonError,
  jsonStats,
  parseXml,
  queryJson,
  serializeXml,
  stringifyJson,
  unwrapJsonString,
  xmlStats,
  xmlToJson,
  xpathQuery,
  type Difference,
  type Indent,
} from '../../lib/toolsPro'
import { CopyButton, Check, Choice, Facts, FileButton, PRE, Result, ROW, TD, TH } from './kit'

const INDENTS = [
  { value: '2', label: '2 spaces' },
  { value: '4', label: '4 spaces' },
  { value: 'tab', label: 'Tab' },
  { value: 'minify', label: 'Minify' },
] as const

const bytes = (s: string) => formatBytes(new TextEncoder().encode(s).length)

type Parsed = { ok: true; value: unknown } | { ok: false; info: ReturnType<typeof jsonError> } | null

function parseJson(text: string): Parsed {
  if (!text.trim()) return null
  try {
    return { ok: true, value: JSON.parse(text) }
  } catch (e) {
    return { ok: false, info: jsonError(text, e) }
  }
}

// ---- JSON format -------------------------------------------------------------------------

export function JsonTool() {
  const [text, setText] = useState('')
  const [indent, setIndent] = useState<Indent>('2')
  const [sort, setSort] = useState(false)
  const [view, setView] = useState<'text' | 'tree'>('text')
  const [path, setPath] = useState('')
  const [extra, setExtra] = useState<{ label: string; value: string } | { error: string } | null>(null)
  const parsed = useMemo(() => parseJson(text), [text])
  const out = parsed?.ok ? stringifyJson(parsed.value, indent, sort) : ''
  const stats = parsed?.ok ? jsonStats(parsed.value) : null
  const query = parsed?.ok && path.trim() ? queryJson(parsed.value, path) : null

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <FileButton accept=".json,application/json,text/plain" onText={(t) => setText(t)} />
        <Button variant="secondary" className="px-2 py-1" onClick={() => {
            const r = unwrapJsonString(text)
            setExtra(r.ok ? { label: 'Unwrapped JSON', value: r.value } : { error: r.error })
          }}
        >
          Unwrap stringified JSON
        </Button>
        <Button variant="secondary" className="px-2 py-1" onClick={() => setExtra({ label: 'As a JSON string', value: escapeJsonString(text) })}>
          Escape as a string
        </Button>
        <Button variant="secondary" className="px-2 py-1" onClick={() => (setText(''), setExtra(null), setPath(''))}>
          Clear
        </Button>
      </div>
      <TextField label="JSON" value={text} onChange={setText} multiline rows={10} placeholder='{"paste": "JSON here, or load a file"}' />
      {parsed && !parsed.ok && (
        <Notice tone="error" title="Not valid JSON">
          <p>{parsed.info.message}</p>
          {parsed.info.context && (
            <pre tabIndex={0} className="overflow-auto font-mono text-xs">
              {parsed.info.context}
            </pre>
          )}
        </Notice>
      )}
      {extra && ('error' in extra ? <Notice tone="error">{extra.error}</Notice> : <Result label={extra.label} value={extra.value} />)}
      {parsed?.ok && stats && (
        <>
          <Notice tone="good">Valid JSON.</Notice>
          <Facts
            items={[
              bytes(text),
              `${stats.keys} keys`,
              `${stats.objects} objects`,
              `${stats.arrays} arrays`,
              `depth ${stats.depth}`,
              out.length !== text.length && `${indent === 'minify' ? 'minified' : 'formatted'}: ${bytes(out)}`,
            ]}
          />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Choice legend="Indent" value={indent} onChange={setIndent} options={INDENTS} />
            <Check label="Sort keys A–Z" checked={sort} onChange={setSort} />
            <Choice legend="View" value={view} onChange={setView} options={[{ value: 'text', label: 'Text' }, { value: 'tree', label: 'Tree' }]} />
          </div>
          {view === 'text' ? (
            <Result label="Result" value={out} filename="formatted.json" mime="application/json">
              <Button variant="secondary" className="px-2 py-1" onClick={() => setText(out)}>
                Put in the editor
              </Button>
            </Result>
          ) : (
            <div>
              <p className="text-sm text-slate-700 dark:text-slate-300">Click a key to query its path.</p>
              <div tabIndex={0} aria-label="Tree" role="group" className={PRE + ' font-mono'}>
                <JsonNode name="$" path="$" value={parsed.value} depth={0} onPick={setPath} budget={{ n: 0 }} />
              </div>
            </div>
          )}
          <TextField label="Path query" value={path} onChange={setPath} placeholder="$.items[*].id   or   $..status" help="$ is the root. .name, [0], [-1] (last), [*] (all), ..name (anywhere below)." />
          {query && !query.ok && <Notice tone="error">{query.error}</Notice>}
          {query?.ok && (
            <Result
              label={`${query.value.length} ${query.value.length === 1 ? 'match' : 'matches'}`}
              value={query.value.map((m) => `${m.path} = ${JSON.stringify(m.value)}`).join('\n') || '(nothing at this path)'}
            />
          )}
        </>
      )}
    </div>
  )
}

function preview(v: unknown): string {
  if (Array.isArray(v)) return `[${v.length}]`
  if (v && typeof v === 'object') return `{${Object.keys(v).length}}`
  return JSON.stringify(v)
}

function JsonNode({
  name,
  path,
  value,
  depth,
  onPick,
  budget,
}: {
  name: string
  path: string
  value: unknown
  depth: number
  onPick: (p: string) => void
  budget: { n: number }
}) {
  budget.n++
  if (budget.n > 3000) return budget.n === 3001 ? <div>… (tree cut off at 3,000 nodes; use the text view)</div> : null
  const key = (
    <button type="button" className="text-accent-800 hover:underline dark:text-accent-300" onClick={() => onPick(path)}>
      {name}
    </button>
  )
  const isObj = value !== null && typeof value === 'object'
  if (!isObj)
    return (
      <div className="pl-4">
        {key}: <span className={typeof value === 'string' ? 'text-emerald-800 dark:text-emerald-300' : ''}>{JSON.stringify(value)}</span>
      </div>
    )
  const entries: [string | number, unknown][] = Array.isArray(value) ? value.map((v, i) => [i, v]) : Object.entries(value as object)
  return (
    <details open={depth < 2} className="pl-4">
      <summary className="cursor-pointer">
        {key} <span className="text-slate-600 dark:text-slate-400">{preview(value)}</span>
      </summary>
      {entries.map(([k, v]) => (
        <JsonNode key={String(k)} name={String(k)} path={childPath(path, k)} value={v} depth={depth + 1} onPick={onPick} budget={budget} />
      ))}
    </details>
  )
}

// ---- JSON compare ------------------------------------------------------------------------

const KIND_LABEL: Record<Difference['kind'], string> = { added: 'Added', removed: 'Removed', changed: 'Changed', type: 'Type changed' }

export function JsonCompareTool() {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [ignoreOrder, setIgnoreOrder] = useState(false)
  const [loose, setLoose] = useState(false)
  const [ignoreKeys, setIgnoreKeys] = useState('')
  const [filter, setFilter] = useState('all')
  const [ran, setRan] = useState(false)
  const pa = parseJson(a)
  const pb = parseJson(b)
  const keys = ignoreKeys.split(',').map((k) => k.trim()).filter(Boolean)
  const diffs = ran && pa?.ok && pb?.ok ? compareJsonWith(pa.value, pb.value, { ignoreArrayOrder: ignoreOrder, ignoreKeys: keys, looseTypes: loose }) : null
  const shown = diffs?.filter((d) => filter === 'all' || d.kind === filter) ?? []
  const counts = (k: Difference['kind']) => diffs?.filter((d) => d.kind === k).length ?? 0
  const show = (v: unknown) => (v === undefined ? '' : JSON.stringify(v))

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        {(
          [
            ['Left (e.g. expected)', a, setA, pa],
            ['Right (e.g. actual)', b, setB, pb],
          ] as const
        ).map(([label, val, set, p]) => (
          <div key={label} className="space-y-1">
            <TextField label={label} value={val} onChange={(v) => (set(v), setRan(false))} multiline rows={10} />
            <div className="flex flex-wrap items-center gap-2">
              <FileButton label={`Load ${label.split(' ')[0].toLowerCase()} file`} accept=".json,application/json,text/plain" onText={(t) => (set(t), setRan(false))} />
              {p?.ok && (
                <Button variant="secondary" className="px-2 py-1" onClick={() => set(JSON.stringify(p.value, null, 2))}>
                  Format
                </Button>
              )}
              {p && !p.ok && <span className="text-sm text-red-800 dark:text-red-200">Not valid JSON: {p.info.message}</span>}
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
        <Check label="Ignore array order" checked={ignoreOrder} onChange={setIgnoreOrder} />
        <Check label='Treat 1 and "1" as equal' checked={loose} onChange={setLoose} />
        <div className="min-w-56">
          <TextField label="Ignore these keys" value={ignoreKeys} onChange={setIgnoreKeys} placeholder="updatedAt, requestId" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setRan(true)} disabled={!pa?.ok || !pb?.ok}>
          Compare
        </Button>
        <Button variant="secondary" onClick={() => (setA(b), setB(a))}>
          Swap sides
        </Button>
      </div>
      {diffs && diffs.length === 0 && <Notice tone="good">No differences{keys.length ? ' (ignoring the listed keys)' : ''}. Key order is ignored.</Notice>}
      {diffs && diffs.length > 0 && (
        <div className="space-y-2">
          <Facts items={[`${diffs.length} differences`, `${counts('changed')} changed`, `${counts('added')} added`, `${counts('removed')} removed`, `${counts('type')} type changes`]} />
          <div className="flex flex-wrap items-end gap-3">
            <SelectField
              label="Show"
              inline
              value={filter}
              onChange={setFilter}
              options={[{ value: 'all', label: 'All' }, ...(['changed', 'added', 'removed', 'type'] as const).map((k) => ({ value: k, label: KIND_LABEL[k] }))]}
            />
            <CopyButton text={differencesAsText(diffs)} label="Copy as text" />
            <Button
              variant="secondary"
              className="px-2 py-1"
              onClick={() => downloadBlob('json-differences.csv', toCsv([['Path', 'Change', 'Left', 'Right'], ...diffs.map((d) => [d.path, KIND_LABEL[d.kind], show(d.left), show(d.right)])]), 'text/csv')}
            >
              Download CSV
            </Button>
          </div>
          <div tabIndex={0} className="max-h-[32rem] overflow-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">JSON differences</caption>
              <thead>
                <tr>
                  <th scope="col" className={TH}>Path</th>
                  <th scope="col" className={TH}>Change</th>
                  <th scope="col" className={TH}>Left</th>
                  <th scope="col" className={TH}>Right</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((d) => (
                  <tr key={d.path + d.kind} className={ROW}>
                    <td className={TD + ' font-mono'}>{d.path}</td>
                    <td className={TD}>{KIND_LABEL[d.kind]}</td>
                    <td className={TD + ' font-mono break-all ' + (d.kind !== 'added' ? 'bg-red-50 dark:bg-red-950/40' : '')}>{show(d.left)}</td>
                    <td className={TD + ' font-mono break-all ' + (d.kind !== 'removed' ? 'bg-emerald-50 dark:bg-emerald-950/40' : '')}>{show(d.right)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

// ---- XML ---------------------------------------------------------------------------------

export function XmlTool() {
  const [text, setText] = useState('')
  const [indent, setIndent] = useState<Indent>('2')
  const [as, setAs] = useState<'xml' | 'json'>('xml')
  const [xpath, setXpath] = useState('')
  const parsed = useMemo(() => (text.trim() ? parseXml(text) : null), [text])
  const stats = parsed?.ok ? xmlStats(parsed.value) : null
  const out = parsed?.ok ? (as === 'xml' ? serializeXml(parsed.value, indent, text) : JSON.stringify(xmlToJson(parsed.value), null, 2)) : ''
  const q = parsed?.ok && xpath.trim() ? xpathQuery(parsed.value, xpath) : null

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <FileButton accept=".xml,text/xml,application/xml,text/plain" onText={setText} />
        <Button variant="secondary" className="px-2 py-1" onClick={() => (setText(''), setXpath(''))}>
          Clear
        </Button>
      </div>
      <TextField label="XML" value={text} onChange={setText} multiline rows={10} />
      {parsed && !parsed.ok && <Notice tone="error">{parsed.error}</Notice>}
      {parsed?.ok && stats && (
        <>
          <Notice tone="good">Well-formed XML.</Notice>
          <Facts
            items={[
              bytes(text),
              `root <${stats.root}>`,
              `${stats.elements} elements`,
              `${stats.attributes} attributes`,
              `depth ${stats.depth}`,
              stats.namespaces.length > 0 && `namespaces: ${stats.namespaces.join(', ')}`,
            ]}
          />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Choice legend="Output" value={as} onChange={setAs} options={[{ value: 'xml', label: 'XML' }, { value: 'json', label: 'JSON' }]} />
            {as === 'xml' && <Choice legend="Indent" value={indent} onChange={setIndent} options={INDENTS} />}
          </div>
          <Result label="Result" value={out} filename={as === 'xml' ? 'formatted.xml' : 'converted.json'} mime={as === 'xml' ? 'application/xml' : 'application/json'} />
          <TextField
            label="XPath"
            value={xpath}
            onChange={setXpath}
            placeholder='//claim[@status="DENIED"]/id   or   count(//claim)'
            help="XPath 1.0. Examples: //tag, //tag/text(), //tag[@attr='x'], count(//tag), sum(//amount). Elements with a namespace need local-name(): //*[local-name()='tag']."
          />
          {q && !q.ok && <Notice tone="error">{q.error}</Notice>}
          {q?.ok && <Result label={`${q.value.length} ${q.value.length === 1 ? 'result' : 'results'}`} value={q.value.join('\n') || '(no match)'} />}
        </>
      )}
    </div>
  )
}
