// Table compare: two CSV or Excel exports matched by key columns.
import { useEffect, useMemo, useState } from 'react'
import Button from '../../components/Button'
import { SelectField, TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { compareTables, differenceRows, suggestKey, toTable, type Table } from '../../lib/tableCompare'
import { toCsv } from '../../lib/tools'
import { detectDelimiter, downloadBlob, markdownTable, parseDelimited } from '../../lib/toolsPro'
import { readXlsx, type Sheet } from '../../lib/xlsx'
import { Check, Choice, CopyButton, Facts, FileButton, ROW, TD, TH } from './kit'

const MAX_ROWS = 1000

interface Side {
  text: string
  sheets: Sheet[] | null
  sheet: number
  file: string
  error: string
}
const EMPTY: Side = { text: '', sheets: null, sheet: 0, file: '', error: '' }

function rowsOf(s: Side): string[][] {
  if (s.sheets) return s.sheets[s.sheet]?.rows ?? []
  if (!s.text.trim()) return []
  return parseDelimited(s.text, detectDelimiter(s.text))
}

function SideInput({ label, side, set }: { label: string; side: Side; set: (s: Side) => void }) {
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{label}</span>
        <FileButton
          label={`Load ${label.split(' ')[0]} file`}
          accept=".csv,.tsv,.txt,.xlsx"
          onBytes={async (bytes, name) => {
            if (/\.xlsx$/i.test(name)) {
              try {
                const sheets = await readXlsx(bytes)
                if (!sheets.length) throw new Error('no sheets found')
                set({ text: '', sheets, sheet: 0, file: name, error: '' })
              } catch (e) {
                set({ ...EMPTY, error: `This Excel file could not be read: ${e instanceof Error ? e.message : 'unknown error'}. Save it as CSV and load that instead.` })
              }
            } else if (/\.xls$/i.test(name)) {
              set({ ...EMPTY, error: 'Old .xls files are not supported: save as .xlsx or CSV.' })
            } else {
              set({ text: new TextDecoder().decode(bytes).replace(/^\ufeff/, ''), sheets: null, sheet: 0, file: name, error: '' })
            }
          }}
          onError={(m) => set({ ...EMPTY, error: m })}
        />
        {side.file && <span className="text-sm break-all">{side.file}</span>}
      </div>
      {side.sheets ? (
        <>
          {side.sheets.length > 1 && (
            <SelectField
              label={`${label.split(' ')[0]} sheet`}
              value={String(side.sheet)}
              onChange={(v) => set({ ...side, sheet: Number(v) })}
              options={side.sheets.map((s, i) => ({ value: String(i), label: s.name }))}
            />
          )}
          <p className="text-sm">
            {side.sheets[side.sheet]?.rows.length ?? 0} rows read from “{side.sheets[side.sheet]?.name}”.{' '}
            <button type="button" className="underline" onClick={() => set(EMPTY)}>
              Paste text instead
            </button>
          </p>
        </>
      ) : (
        <TextField label={`${label} (paste CSV or copied Excel cells)`} value={side.text} onChange={(text) => set({ ...side, text, file: '' })} multiline rows={6} />
      )}
      {side.error && <Notice tone="error">{side.error}</Notice>}
    </div>
  )
}

function changedRowView(t: Table, row: string[]) {
  return t.header.map((h, i) => `${h}: ${row[i]}`).join(' · ')
}

export default function TableCompareTool() {
  const [a, setA] = useState<Side>({ ...EMPTY, text: 'claim_id,patient,amount,status\nC-1,Ana Cruz,100.00,Approved\nC-2,Ben Reyes,250,Pending\nC-3,Carla Lim,80,Denied' })
  const [b, setB] = useState<Side>({ ...EMPTY, text: 'claim_id,patient,amount,status\nC-1,Ana Cruz,100,Approved\nC-2,Ben Reyes,275,Approved\nC-4,Dan Uy,60,Pending' })
  const [header, setHeader] = useState(true)
  const [keys, setKeys] = useState<string[] | null>(null)
  const [trim, setTrim] = useState(true)
  const [ignoreCase, setIgnoreCase] = useState(false)
  const [numeric, setNumeric] = useState(true)
  const [ignore, setIgnore] = useState<string[]>([])
  const [view, setView] = useState<'changed' | 'added' | 'removed'>('changed')

  const ta = useMemo(() => toTable(rowsOf(a), header), [a, header])
  const tb = useMemo(() => toTable(rowsOf(b), header), [b, header])
  const ready = ta.rows.length > 0 && tb.rows.length > 0
  const common = useMemo(() => ta.header.filter((h) => tb.header.some((x) => x.trim().toLowerCase() === h.trim().toLowerCase())), [ta, tb])

  // Pick a key automatically when the columns change, until the user chooses.
  const suggestion = useMemo(() => (ready ? suggestKey(ta, tb) : null), [ready, ta, tb])
  useEffect(() => {
    setKeys((k) => (k && k.every((x) => common.includes(x)) ? k : null))
  }, [common])
  const keyText = (keys ?? (suggestion ? [suggestion] : [])).join('\u0000')
  const activeKeys = useMemo(() => (keyText ? keyText.split('\u0000') : []), [keyText])

  const result = useMemo(
    () => (ready ? compareTables(ta, tb, { keys: activeKeys, trim, ignoreCase, numeric, ignoreColumns: ignore }) : null),
    [ready, ta, tb, activeKeys, trim, ignoreCase, numeric, ignore],
  )

  const toggle = (list: string[], h: string) => (list.includes(h) ? list.filter((x) => x !== h) : [...list, h])

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-700 dark:text-slate-300">
        Compare two exports of the same report, e.g. before and after a release or a data migration. Rows are matched by key columns, so a different row order does not count
        as a change.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <SideInput label="A (before)" side={a} set={setA} />
        <SideInput label="B (after)" side={b} set={setB} />
      </div>
      <Check label="First row is the header" checked={header} onChange={setHeader} />

      {ready && result && (
        <>
          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">Key columns (identify a row)</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {common.map((h) => (
                <Check key={h} label={h} checked={activeKeys.includes(h)} onChange={() => setKeys(toggle(activeKeys, h))} />
              ))}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {activeKeys.length === 0
                ? 'No key chosen: rows are compared by position (row 1 with row 1), so an inserted row shifts everything after it.'
                : keys === null
                  ? `Chosen automatically because it is unique and filled in both: ${activeKeys.join(', ')}.`
                  : `Matching rows by ${activeKeys.join(' + ')}.`}
            </p>
          </fieldset>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <Check label="Ignore spaces at the start and end" checked={trim} onChange={setTrim} />
            <Check label="Ignore upper/lower case" checked={ignoreCase} onChange={setIgnoreCase} />
            <Check label="Treat 100 and 100.00 as equal" checked={numeric} onChange={setNumeric} />
          </div>
          {common.length > activeKeys.length && (
            <fieldset>
              <legend className="text-sm font-medium">Columns to ignore (e.g. export time)</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {common
                  .filter((h) => !activeKeys.includes(h))
                  .map((h) => (
                    <Check key={h} label={h} checked={ignore.includes(h)} onChange={() => setIgnore(toggle(ignore, h))} />
                  ))}
              </div>
            </fieldset>
          )}

          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Comparison summary">
            {(
              [
                ['Same rows', result.same],
                ['Changed rows', result.changed.length],
                ['Changed cells', result.changedCells],
                ['Only in A (removed)', result.removed.length],
                ['Only in B (added)', result.added.length],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="rounded-md border border-slate-200 px-3 py-2 dark:border-slate-800">
                <dt className="text-xs text-slate-600 dark:text-slate-300">{k}</dt>
                <dd className="text-xl font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <Facts items={[`A: ${ta.rows.length} rows, ${ta.header.length} columns`, `B: ${tb.rows.length} rows, ${tb.header.length} columns`]} />
          {(result.onlyA.length > 0 || result.onlyB.length > 0) && (
            <Notice tone="warn">
              Columns differ.{result.onlyA.length > 0 && ` Only in A: ${result.onlyA.join(', ')}.`}
              {result.onlyB.length > 0 && ` Only in B: ${result.onlyB.join(', ')}.`} These columns are not compared.
            </Notice>
          )}
          {(result.duplicateKeysA.length > 0 || result.duplicateKeysB.length > 0) && (
            <Notice tone="warn">
              The key is not unique, so only the first row with each key is compared.
              {result.duplicateKeysA.length > 0 && ` Repeated in A: ${result.duplicateKeysA.slice(0, 10).join(', ')}${result.duplicateKeysA.length > 10 ? '…' : ''}.`}
              {result.duplicateKeysB.length > 0 && ` Repeated in B: ${result.duplicateKeysB.slice(0, 10).join(', ')}${result.duplicateKeysB.length > 10 ? '…' : ''}.`} Add
              another key column, or report the duplicates if the key should be unique.
            </Notice>
          )}
          {(result.emptyKeysA > 0 || result.emptyKeysB > 0) && (
            <Notice tone="warn">
              Rows with an empty key: {result.emptyKeysA} in A, {result.emptyKeysB} in B.
            </Notice>
          )}

          <Choice
            legend="Show"
            value={view}
            onChange={setView}
            options={[
              { value: 'changed', label: `Changed (${result.changed.length})` },
              { value: 'removed', label: `Only in A (${result.removed.length})` },
              { value: 'added', label: `Only in B (${result.added.length})` },
            ]}
          />
          {view === 'changed' &&
            (result.changed.length === 0 ? (
              <p className="text-sm">No changed rows.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">Changed cells</caption>
                  <thead>
                    <tr>
                      <th className={TH}>Key</th>
                      <th className={TH}>Column</th>
                      <th className={TH}>A (before)</th>
                      <th className={TH}>B (after)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.changed.slice(0, MAX_ROWS).flatMap((r) =>
                      r.changes.map((x, i) => (
                        <tr key={r.key + x.column} className={ROW}>
                          <td className={TD + ' font-mono'}>{i === 0 ? r.key : ''}</td>
                          <td className={TD}>{x.column}</td>
                          <td className={TD + ' font-mono break-all'}>
                            <del className="bg-red-100 text-red-950 no-underline dark:bg-red-950 dark:text-red-50">{x.before === '' ? '(empty)' : x.before}</del>
                          </td>
                          <td className={TD + ' font-mono break-all'}>
                            <ins className="bg-emerald-100 text-emerald-950 no-underline dark:bg-emerald-950 dark:text-emerald-50">{x.after === '' ? '(empty)' : x.after}</ins>
                          </td>
                        </tr>
                      )),
                    )}
                  </tbody>
                </table>
              </div>
            ))}
          {view !== 'changed' &&
            ((view === 'added' ? result.added : result.removed).length === 0 ? (
              <p className="text-sm">None.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {(view === 'added' ? result.added : result.removed).slice(0, MAX_ROWS).map((r) => (
                  <li key={r.key} className="font-mono break-all">
                    <strong>{r.key}</strong> — {changedRowView(view === 'added' ? tb : ta, r.row)}
                  </li>
                ))}
              </ul>
            ))}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" className="px-2 py-1" onClick={() => downloadBlob('differences.csv', toCsv(differenceRows(result, ta, tb)), 'text/csv')}>
              Download differences as CSV
            </Button>
            <CopyButton
              text={
                `Compared A (${ta.rows.length} rows) with B (${tb.rows.length} rows) by ${activeKeys.join(' + ') || 'row position'}: ${result.same} same, ${result.changed.length} changed (${result.changedCells} cells), ${result.removed.length} only in A, ${result.added.length} only in B.\n\n` +
                markdownTable(
                  ['Key', 'Column', 'A (before)', 'B (after)'],
                  result.changed.slice(0, 50).flatMap((r) => r.changes.map((x) => [r.key, x.column, x.before, x.after])),
                )
              }
              label="Copy summary for ticket"
            />
          </div>
        </>
      )}
      {!ready && <p className="text-sm">Load or paste both tables to compare them.</p>}
    </div>
  )
}
