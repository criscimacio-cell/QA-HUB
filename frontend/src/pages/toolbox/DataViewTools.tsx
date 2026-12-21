import { useMemo, useState } from 'react'
import Button from '../../components/Button'
import { SelectField, TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { csvHasUnclosedQuote } from '../../lib/tools'
import {
  DELIMITERS,
  detectDelimiter,
  diffRows,
  downloadBlob,
  duplicateRowCount,
  inlineDiff,
  markdownTable,
  parseDelimited,
  profileColumns,
  rowsToJson,
  unifiedDiff,
  type DiffRow,
} from '../../lib/toolsPro'
import { Check, Choice, CopyButton, Facts, FileButton, ROW, TD, TH } from './kit'

// ---- CSV view ----------------------------------------------------------------------------

const SHOW_ROWS = 1000

export function CsvTool() {
  const [text, setText] = useState('')
  const [delim, setDelim] = useState('auto')
  const [header, setHeader] = useState(true)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 } | null>(null)
  const [profile, setProfile] = useState(false)
  const detected = useMemo(() => (text.trim() ? detectDelimiter(text) : ','), [text])
  const d = delim === 'auto' ? detected : delim
  const all = useMemo(() => parseDelimited(text, d), [text, d])
  const width = Math.max(0, ...all.map((r) => r.length))
  const head = header && all.length ? all[0] : Array.from({ length: width }, (_, i) => `Column ${i + 1}`)
  const body = header ? all.slice(1) : all
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    let rows = needle ? body.filter((r) => r.some((c) => c.toLowerCase().includes(needle))) : body
    if (sort) {
      const num = (v: string) => Number(v.replace(/,/g, ''))
      const numeric = rows.every((r) => !r[sort.col]?.trim() || Number.isFinite(num(r[sort.col])))
      rows = [...rows].sort((a, b) => {
        const x = a[sort.col] ?? ''
        const y = b[sort.col] ?? ''
        return sort.dir * (numeric ? num(x || '0') - num(y || '0') : x.localeCompare(y))
      })
    }
    return rows
  }, [body, q, sort])
  const ragged = body.filter((r) => r.length !== head.length).length
  const dups = useMemo(() => duplicateRowCount(body), [body])
  const delimName = DELIMITERS.find((x) => x.value === detected)?.label ?? 'Comma'

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <FileButton accept=".csv,.tsv,.txt,text/csv,text/plain" onText={(t) => (setText(t), setSort(null))} />
        <Button variant="secondary" className="px-2 py-1" onClick={() => setText('')}>
          Clear
        </Button>
      </div>
      <TextField label="CSV text" value={text} onChange={(v) => (setText(v), setSort(null))} multiline rows={6} />
      {csvHasUnclosedQuote(text) && <Notice tone="warn">A quote (&quot;) is opened but never closed, so everything after it is read as one cell.</Notice>}
      {all.length > 0 && (
        <>
          <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
            <SelectField
              label="Delimiter"
              inline
              value={delim}
              onChange={setDelim}
              options={[{ value: 'auto', label: `Auto (${delimName})` }, ...DELIMITERS.map((x) => ({ value: x.value, label: x.label }))]}
            />
            <Check label="First row is the header" checked={header} onChange={setHeader} />
            <Check label="Column summary" checked={profile} onChange={setProfile} />
            <div className="min-w-56 flex-1">
              <TextField label="Search rows" value={q} onChange={setQ} />
            </div>
          </div>
          <Facts
            items={[
              `${body.length} data ${body.length === 1 ? 'row' : 'rows'}`,
              `${head.length} columns`,
              q && `${filtered.length} match the search`,
              dups > 0 && `${dups} duplicate ${dups === 1 ? 'row' : 'rows'}`,
              ragged > 0 && `${ragged} ${ragged === 1 ? 'row has' : 'rows have'} a different number of columns`,
            ]}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" className="px-2 py-1" onClick={() => downloadBlob('rows.json', rowsToJson(head, filtered), 'application/json')}>
              Download as JSON
            </Button>
            <CopyButton text={markdownTable(head, filtered.slice(0, 200))} label="Copy as Markdown table" />
          </div>
          {profile && (
            <table className="w-full text-sm">
              <caption className="text-left font-medium">Column summary</caption>
              <thead>
                <tr>
                  {['Column', 'Looks like', 'Empty', 'Distinct', 'Extra spaces', 'Lowest', 'Highest'].map((h) => (
                    <th key={h} scope="col" className={TH}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {profileColumns(head, body).map((c, i) => (
                  <tr key={i} className={ROW}>
                    <th scope="row" className={TD + ' font-medium'}>{c.name}</th>
                    <td className={TD}>{c.type}</td>
                    <td className={TD + (c.empty ? ' font-semibold' : '')}>{c.empty}</td>
                    <td className={TD}>{c.unique}</td>
                    <td className={TD + (c.spaces ? ' font-semibold' : '')}>{c.spaces}</td>
                    <td className={TD + ' font-mono'}>{c.min}</td>
                    <td className={TD + ' font-mono'}>{c.max}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div tabIndex={0} className="max-h-[36rem] overflow-auto rounded border border-slate-200 dark:border-slate-800">
            <table className="text-sm">
              <caption className="sr-only">CSV rows</caption>
              <thead className="sticky top-0 bg-white dark:bg-slate-900">
                <tr>
                  <th scope="col" className={TH + ' px-2 text-slate-500'}>
                    #
                  </th>
                  {head.map((h, i) => (
                    <th key={i} scope="col" aria-sort={sort?.col === i ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined} className={TH + ' px-2'}>
                      <button type="button" className="font-medium hover:underline" onClick={() => setSort(sort?.col === i && sort.dir === 1 ? { col: i, dir: -1 } : { col: i, dir: 1 })}>
                        {h || `(column ${i + 1})`}
                        {sort?.col === i ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, SHOW_ROWS).map((r, i) => (
                  <tr key={i} className={ROW}>
                    <td className="px-2 py-1 text-slate-500">{i + 1}</td>
                    {head.map((_, j) => {
                      const c = r[j]
                      const empty = c === undefined || c.trim() === ''
                      const spaced = !empty && c !== c.trim()
                      return (
                        <td
                          key={j}
                          title={empty ? 'Empty' : spaced ? 'Has spaces at the start or end' : undefined}
                          className={'px-2 py-1 whitespace-pre ' + (empty ? 'bg-amber-50 dark:bg-amber-950/40' : spaced ? 'bg-sky-50 underline decoration-dotted dark:bg-sky-950/40' : '')}
                        >
                          {empty ? <span className="text-slate-700 italic dark:text-slate-300">(empty)</span> : c}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length > SHOW_ROWS && <p className="text-sm">First {SHOW_ROWS.toLocaleString()} rows shown. Search or download to see the rest.</p>}
        </>
      )}
    </div>
  )
}

// ---- Text diff ---------------------------------------------------------------------------

function Line({ row, side }: { row: DiffRow; side: 'left' | 'right' }) {
  const text = row[side]
  if (text === null) return <span className="text-slate-400"> </span>
  if (row.kind !== 'changed') return <>{text}</>
  const segs = inlineDiff(row.left!, row.right!)[side]
  return (
    <>
      {segs.map((s, i) =>
        s.changed ? (
          <mark key={i} className={(side === 'left' ? 'bg-red-200 dark:bg-red-800' : 'bg-emerald-200 dark:bg-emerald-800') + ' rounded-sm text-inherit'}>
            {s.text}
          </mark>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </>
  )
}

const ROW_BG: Record<DiffRow['kind'], [string, string]> = {
  same: ['', ''],
  added: ['bg-slate-100 dark:bg-slate-800/60', 'bg-emerald-50 dark:bg-emerald-950/50'],
  removed: ['bg-red-50 dark:bg-red-950/50', 'bg-slate-100 dark:bg-slate-800/60'],
  changed: ['bg-red-50 dark:bg-red-950/50', 'bg-emerald-50 dark:bg-emerald-950/50'],
}

export function DiffTool() {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [ws, setWs] = useState(false)
  const [ic, setIc] = useState(false)
  const [view, setView] = useState<'split' | 'unified'>('split')
  const [onlyChanges, setOnlyChanges] = useState(false)
  const [ran, setRan] = useState(false)
  const out = useMemo(() => (ran ? diffRows(a, b, { ignoreWhitespace: ws, ignoreCase: ic }) : null), [ran, a, b, ws, ic])
  const rows = out?.ok ? out.value : []
  const count = (k: DiffRow['kind']) => rows.filter((r) => r.kind === k).length
  const shown = onlyChanges ? rows.filter((r) => r.kind !== 'same') : rows

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        {(
          [
            ['Before', a, setA],
            ['After', b, setB],
          ] as const
        ).map(([label, val, set]) => (
          <div key={label} className="space-y-1">
            <TextField label={label} value={val} onChange={(v) => (set(v), setRan(false))} multiline rows={10} />
            <FileButton label={`Load ${label.toLowerCase()} file`} onText={(t) => (set(t), setRan(false))} />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Check label="Ignore spaces" checked={ws} onChange={setWs} />
        <Check label="Ignore case" checked={ic} onChange={setIc} />
        <Check label="Only changed lines" checked={onlyChanges} onChange={setOnlyChanges} />
        <Choice legend="View" value={view} onChange={setView} options={[{ value: 'split', label: 'Side by side' }, { value: 'unified', label: 'Unified' }]} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setRan(true)}>Compare</Button>
        <Button variant="secondary" onClick={() => (setA(b), setB(a))}>
          Swap
        </Button>
      </div>
      {out && !out.ok && <Notice tone="error">{out.error}</Notice>}
      {out?.ok && (
        <>
          {rows.every((r) => r.kind === 'same') ? (
            <Notice tone="good">No differences{ws || ic ? ' (with the ignore options on)' : ''}.</Notice>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Facts items={[`${count('changed')} changed`, `${count('added')} added`, `${count('removed')} removed`, `${count('same')} unchanged lines`]} />
              <CopyButton text={unifiedDiff(rows)} label="Copy as unified diff" />
            </div>
          )}
          <div tabIndex={0} aria-label="Differences" className="max-h-[36rem] overflow-auto rounded border border-slate-200 font-mono text-sm dark:border-slate-800">
            <table className="w-full border-collapse">
              <caption className="sr-only">Line differences</caption>
              <tbody>
                {view === 'split'
                  ? shown.map((r, i) => (
                      <tr key={i}>
                        <td className="w-10 px-2 text-right text-slate-500 select-none">{r.leftNo ?? ''}</td>
                        <td className={'w-1/2 px-2 whitespace-pre-wrap break-all ' + ROW_BG[r.kind][0]}>
                          <span className="sr-only">{r.kind === 'removed' || r.kind === 'changed' ? 'removed: ' : ''}</span>
                          <Line row={r} side="left" />
                        </td>
                        <td className="w-10 border-l border-slate-200 px-2 text-right text-slate-500 select-none dark:border-slate-800">{r.rightNo ?? ''}</td>
                        <td className={'w-1/2 px-2 whitespace-pre-wrap break-all ' + ROW_BG[r.kind][1]}>
                          <span className="sr-only">{r.kind === 'added' || r.kind === 'changed' ? 'added: ' : ''}</span>
                          <Line row={r} side="right" />
                        </td>
                      </tr>
                    ))
                  : shown.flatMap((r, i) =>
                      r.kind === 'same'
                        ? [
                            <tr key={i}>
                              <td className="w-6 px-2 text-slate-500 select-none"> </td>
                              <td className="px-2 whitespace-pre-wrap break-all">{r.left}</td>
                            </tr>,
                          ]
                        : [
                            ...(r.left !== null
                              ? [
                                  <tr key={i + 'l'} className={ROW_BG.removed[0]}>
                                    <td className="w-6 px-2 select-none">-</td>
                                    <td className="px-2 whitespace-pre-wrap break-all">
                                      <Line row={r} side="left" />
                                    </td>
                                  </tr>,
                                ]
                              : []),
                            ...(r.right !== null
                              ? [
                                  <tr key={i + 'r'} className={ROW_BG.added[1]}>
                                    <td className="w-6 px-2 select-none">+</td>
                                    <td className="px-2 whitespace-pre-wrap break-all">
                                      <Line row={r} side="right" />
                                    </td>
                                  </tr>,
                                ]
                              : []),
                          ],
                    )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
