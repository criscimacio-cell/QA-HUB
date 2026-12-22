// Character counter: live counts in every unit a limit may use, a limit check, SMS segments,
// hidden characters and a character inspector.
import { useDeferredValue, useId, useMemo, useState, type ReactNode } from 'react'
import Button from '../../components/Button'
import { INPUT, SelectField, TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import {
  charTable,
  cleanText,
  countText,
  cutAt,
  markHidden,
  measure,
  PRESETS,
  smsInfo,
  unitWord,
  UNITS,
  type Unit,
} from '../../lib/textCount'
import { markdownTable } from '../../lib/toolsPro'
import { Check, Choice, CopyButton, FileButton, PRE, ROW, TD, TH } from './kit'

const fmt = (n: number) => n.toLocaleString('en-US')
const plural = (n: number, one: string, many = one + 's') => `${fmt(n)} ${n === 1 ? one : many}`

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-md border border-slate-200 px-3 py-2 dark:border-slate-800">
      <dt className="text-xs text-slate-600 dark:text-slate-300">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
      {note && <dd className="text-xs text-slate-600 dark:text-slate-300">{note}</dd>}
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
      <h3 className="font-semibold">{title}</h3>
      {children}
    </section>
  )
}

const MAX_ROWS = 300

export default function CounterTool() {
  const id = useId()
  const [text, setText] = useState('Juan dela Cruz — ñ, é, 😀 👍🏽\u200b test')
  const [sel, setSel] = useState('')
  const [limit, setLimit] = useState('20')
  const [unit, setUnit] = useState<Unit>('utf8')
  const [trim, setTrim] = useState(false)
  const [onlyUnusual, setOnlyUnusual] = useState(true)
  const [error, setError] = useState('')

  const live = useDeferredValue(text)
  const c = useMemo(() => countText(live), [live])
  const sms = useMemo(() => smsInfo(live), [live])
  const rows = useMemo(() => charTable(live), [live])

  const max = Number(limit)
  const limitOk = /^\d+$/.test(limit.trim()) && max >= 0 && max <= 10_000_000
  const checked = trim ? live.trim() : live
  const used = useMemo(() => measure(checked, unit), [checked, unit])
  const cut = useMemo(() => (limitOk && used > max ? cutAt(checked, unit, max) : null), [checked, unit, max, used, limitOk])
  const shownRows = rows.filter((r) => !onlyUnusual || r.unusual)

  const selCounts = sel
    ? `Selected: ${plural(measure(sel, 'graphemes'), 'character')} · ${plural(measure(sel, 'utf16'), 'UTF-16 unit')} · ${plural(measure(sel, 'utf8'), 'byte')}`
    : 'Select part of the text to count just that part.'

  const summary = [
    ['Characters', c.graphemes],
    ['Code points', c.codePoints],
    ['UTF-16 units', c.utf16],
    ['UTF-8 bytes', c.utf8],
    ['Words', c.words],
    ['Sentences', c.sentences],
    ['Lines', c.lines],
    ['Paragraphs', c.paragraphs],
  ] as const

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor={id} className="block text-sm font-medium text-slate-800 dark:text-slate-200">
          Text
        </label>
        <textarea
          id={id}
          value={text}
          rows={8}
          aria-describedby={`${id}-sel`}
          className={INPUT + ' font-mono'}
          onChange={(e) => {
            setText(e.target.value)
            setSel('')
          }}
          onSelect={(e) => {
            const t = e.currentTarget
            setSel(t.value.slice(t.selectionStart, t.selectionEnd))
          }}
        />
        <p id={`${id}-sel`} className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          {selCounts}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <FileButton label="Load text file" accept=".txt,.csv,.json,.xml,.log,.md,text/*" maxBytes={5 * 1024 * 1024} onText={(t) => (setText(t), setError(''))} onError={setError} />
          <Button variant="secondary" className="px-2 py-1" onClick={() => setText('')}>
            Clear
          </Button>
          <CopyButton text={text} label="Copy text" />
        </div>
        {error && <Notice tone="error">{error}</Notice>}
      </div>

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Counts">
        {summary.map(([k, v]) => (
          <Tile key={k} label={k} value={fmt(v)} />
        ))}
      </dl>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Counts update as you type. "Characters" is what a person sees; the other three are what systems often count instead, and they differ as soon as the text has
        accents, emoji or other non-English letters.
      </p>

      <Section title="Check against a limit">
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-36">
            <TextField label="Limit" value={limit} onChange={setLimit} error={limitOk ? undefined : 'A whole number.'} />
          </div>
          <SelectField
            label="Common limits"
            value=""
            onChange={(v) => {
              const p = PRESETS[Number(v)]
              if (p) {
                setLimit(String(p.limit))
                setUnit(p.unit)
              }
            }}
            options={[{ value: '', label: 'Choose a preset…' }, ...PRESETS.map((p, i) => ({ value: String(i), label: p.label }))]}
          />
        </div>
        <Choice legend="Count as" value={unit} onChange={setUnit} options={UNITS.map((u) => ({ value: u.value, label: u.label }))} />
        <p className="text-sm text-slate-600 dark:text-slate-300">{UNITS.find((u) => u.value === unit)!.label} is {UNITS.find((u) => u.value === unit)!.hint}. Presets are typical defaults; check the real system's settings.</p>
        <Check label="Ignore spaces at the start and end (if the form trims them)" checked={trim} onChange={setTrim} />
        {limitOk && (
          <>
            <div className="space-y-1">
              <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" aria-hidden="true">
                <div
                  className={'h-full ' + (used > max ? 'bg-red-600' : used / Math.max(max, 1) >= 0.9 ? 'bg-amber-500' : 'bg-emerald-600')}
                  style={{ width: `${max === 0 ? (used ? 100 : 0) : Math.min(100, (used / max) * 100)}%` }}
                />
              </div>
              <p className="text-sm">
                {fmt(used)} of {fmt(max)} {unitWord(unit, max)} ·{' '}
                {used > max ? (
                  <strong className="text-red-700 dark:text-red-300">{fmt(used - max)} over the limit</strong>
                ) : (
                  <span>{fmt(max - used)} left</span>
                )}
              </p>
            </div>
            <ul className="grid gap-1 text-sm sm:grid-cols-2">
              {UNITS.map((u) => {
                const n = measure(checked, u.value)
                return (
                  <li key={u.value}>
                    {u.label}: <strong>{fmt(n)}</strong> {n > max ? <span className="text-red-700 dark:text-red-300">({fmt(n - max)} over)</span> : <span>({fmt(max - n)} left)</span>}
                  </li>
                )
              })}
            </ul>
            {cut && (
              <>
                <div>
                  <span className="font-medium">What fits and what is cut off</span>
                  <pre className={PRE + ' whitespace-pre-wrap break-all'} aria-label="Text with the part over the limit marked">
                    {cut.kept}
                    <mark className="bg-red-200 text-red-950 dark:bg-red-900 dark:text-red-50">{cut.over}</mark>
                  </pre>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">The highlighted part is over the limit.</p>
                </div>
                {cut.splits && <Notice tone="warn">{cut.splits}</Notice>}
                <div className="flex flex-wrap gap-2">
                  <CopyButton text={cut.kept} label="Copy the part that fits" />
                  <CopyButton text={cut.over} label="Copy the part over the limit" />
                </div>
              </>
            )}
          </>
        )}
      </Section>

      <Section title="Details">
        <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              ['Bytes in UTF-16', fmt(c.utf16Bytes)],
              ['Bytes in Latin-1', c.latin1 === null ? "doesn't fit" : fmt(c.latin1)],
              ['Letters', `${fmt(c.letters)} (${fmt(c.uppercase)} upper, ${fmt(c.lowercase)} lower)`],
              ['Digits', fmt(c.digits)],
              ['Punctuation', fmt(c.punctuation)],
              ['Spaces and other whitespace', fmt(c.whitespace)],
              ['Non-ASCII characters', fmt(c.nonAscii)],
              ['Emoji', fmt(c.emoji)],
              ['Combining marks', fmt(c.combining)],
              ['Longest line', plural(c.longestLine, 'character')],
              ['Line endings', [c.lineEndings.lf && `${c.lineEndings.lf} LF`, c.lineEndings.crlf && `${c.lineEndings.crlf} CRLF`, c.lineEndings.cr && `${c.lineEndings.cr} CR`].filter(Boolean).join(', ') || 'none'],
              ['Space at start / end', `${c.leadingSpace ? 'yes' : 'no'} / ${c.trailingSpace ? 'yes' : 'no'}`],
              ['Double spaces', fmt(c.doubleSpaces)],
              ['Scripts', c.scripts.join(', ') || 'none'],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-slate-100 py-1 dark:border-slate-900">
              <dt className="text-slate-600 dark:text-slate-300">{k}</dt>
              <dd className="text-right font-medium tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        {[c.lineEndings.lf, c.lineEndings.crlf, c.lineEndings.cr].filter(Boolean).length > 1 && (
          <Notice tone="warn">Mixed line endings: the text was probably pasted from more than one place. Some systems count CRLF as 2 characters.</Notice>
        )}
        {c.scripts.length > 1 && c.scripts.includes('Latin') && (c.scripts.includes('Cyrillic') || c.scripts.includes('Greek')) && (
          <Notice tone="warn">Latin letters are mixed with Cyrillic or Greek ones. Some of these look identical (a / а), so a search or a duplicate check may fail. See the characters table below.</Notice>
        )}
      </Section>

      <Section title="SMS">
        <p className="text-sm">
          {sms.units === 0 ? (
            'Empty.'
          ) : (
            <>
              <strong>{sms.encoding}</strong> · {plural(sms.units, sms.encoding === 'GSM-7' ? 'unit' : 'UTF-16 unit')} · <strong>{plural(sms.segments, 'message')}</strong> ({sms.perSegment} per
              message{sms.segments > 1 ? ' when split' : ''})
            </>
          )}
        </p>
        {sms.forcing.length > 0 && (
          <p className="text-sm text-slate-700 dark:text-slate-300">
            Not in the standard SMS alphabet, so the whole message drops to 70 per message: <span className="font-mono">{sms.forcing.slice(0, 20).map(markHidden).join(' ')}</span>
            {sms.forcing.length > 20 && ` and ${sms.forcing.length - 20} more`}
          </p>
        )}
        {sms.doubles.length > 0 && (
          <p className="text-sm text-slate-700 dark:text-slate-300">
            These count as 2 each: <span className="font-mono">{sms.doubles.map(markHidden).join(' ')}</span>
          </p>
        )}
        <p className="text-sm text-slate-600 dark:text-slate-300">Standard GSM arithmetic. Some providers count differently: confirm with the one the system uses.</p>
      </Section>

      <Section title="Hidden characters">
        {c.hidden.length === 0 ? (
          <p className="text-sm">None found.</p>
        ) : (
          <>
            <Notice tone="warn">
              Found:{' '}
              {c.hidden.map((h) => `${h.name} (${h.code}) ×${h.count}`).join(', ')}. They often come from copy and paste, and make values look equal when they are not.
            </Notice>
            <div>
              <span className="font-medium">Text with hidden characters shown</span>
              <pre className={PRE + ' whitespace-pre-wrap break-all'} aria-label="Text with hidden characters shown">
                {markHidden(live)}
              </pre>
            </div>
            <div className="flex flex-wrap gap-2">
              <CopyButton text={cleanText(live)} label="Copy without hidden characters" />
              <Button variant="secondary" className="px-2 py-1" onClick={() => setText(cleanText(text))}>
                Remove them from the text
              </Button>
            </div>
          </>
        )}
      </Section>

      <Section title="Characters">
        <div className="flex flex-wrap items-center gap-4">
          <Check label="Only unusual characters (non-ASCII, hidden)" checked={onlyUnusual} onChange={setOnlyUnusual} />
          <CopyButton
            text={markdownTable(['Character', 'Code', 'Kind', 'Count'], shownRows.map((r) => [markHidden(r.char).replace(/\n/, '↵'), r.code, r.kind, String(r.count)]))}
            label="Copy as Markdown table"
          />
        </div>
        {shownRows.length === 0 ? (
          <p className="text-sm">{onlyUnusual ? 'Only plain ASCII characters.' : 'No text.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Characters in the text</caption>
              <thead>
                <tr>
                  <th className={TH}>Character</th>
                  <th className={TH}>Code</th>
                  <th className={TH}>Kind</th>
                  <th className={TH}>Count</th>
                  <th className={TH}>UTF-8 bytes</th>
                </tr>
              </thead>
              <tbody>
                {shownRows.slice(0, MAX_ROWS).map((r) => (
                  <tr key={r.code} className={ROW}>
                    <td className={TD + ' font-mono'}>{r.char === '\n' ? '↵' : markHidden(r.char)}</td>
                    <td className={TD + ' font-mono'}>{r.code}</td>
                    <td className={TD}>{r.kind}</td>
                    <td className={TD + ' tabular-nums'}>{fmt(r.count)}</td>
                    <td className={TD + ' tabular-nums'}>{measure(r.char, 'utf8')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shownRows.length > MAX_ROWS && <p className="text-sm">Showing {MAX_ROWS} of {fmt(shownRows.length)} distinct characters.</p>}
          </div>
        )}
      </Section>
    </div>
  )
}
