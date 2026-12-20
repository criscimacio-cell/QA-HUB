import { useMemo, useState, type ReactNode } from 'react'
import Button from '../../components/Button'
import { TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { copyText } from '../../lib/format'
import {
  addMonths,
  ageOn,
  boundaryValues,
  convertTimestamp,
  curlForTicket,
  edgeInputs,
  fullCombinationCount,
  pairwise,
  parseCurl,
  parseDay,
  parseParameters,
  periodBoundaries,
  showDay,
  textStats,
  weekday,
} from '../../lib/qaTools'
import { toCsv } from '../../lib/tools'
import { Output } from './TextTools'

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      variant="secondary"
      className="px-2 py-1"
      onClick={async () => {
        await copyText(text)
        setCopied(true)
      }}
    >
      {copied ? 'Copied' : label}
    </Button>
  )
}

function Table({ head, rows, caption }: { head: string[]; rows: ReactNode[][]; caption?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="pr-4 pb-1 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-slate-200 align-top dark:border-slate-800">
              {r.map((c, j) => (
                <td key={j} className="py-1 pr-4">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-slate-200 pt-4 first:border-t-0 first:pt-0 dark:border-slate-800">
      <h3 className="font-semibold">{title}</h3>
      {children}
    </section>
  )
}

const Mono = ({ children }: { children: ReactNode }) => <span className="font-mono">{children}</span>

// ---- Boundary values -------------------------------------------------------------------

export function BoundaryTool() {
  const [min, setMin] = useState('1')
  const [max, setMax] = useState('30')
  const [step, setStep] = useState('1')
  const result = useMemo(() => boundaryValues(min, max, step), [min, max, step])
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-700 dark:text-slate-300">
        For a field with an allowed range, such as quantity 1–30 or amount 0.01–9,999.99. Step is the smallest change: 1
        for whole numbers, 0.01 for money.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField label="Minimum allowed" value={min} onChange={setMin} />
        <TextField label="Maximum allowed" value={max} onChange={setMax} />
        <TextField label="Step" value={step} onChange={setStep} />
      </div>
      {!result.ok ? (
        <Notice tone="error">{result.error}</Notice>
      ) : (
        <>
          <Table
            caption="Boundary values"
            head={['Value', 'Expected', 'Why']}
            rows={result.value.map((r) => [<Mono key="v">{r.value}</Mono>, r.expected, r.why])}
          />
          <p className="text-sm text-slate-600 dark:text-slate-300">
            "Expected" assumes the minimum and maximum are both allowed. If the requirement says "less than" or "above",
            move the range by one step.
          </p>
          <CopyButton
            label="Copy as CSV"
            text={toCsv([['Value', 'Expected', 'Why'], ...result.value.map((r) => [r.value, r.expected, r.why])])}
          />
        </>
      )}
    </div>
  )
}

// ---- Dates -------------------------------------------------------------------------------

function dayOrError(text: string): number | string {
  if (!text.trim()) return ''
  return parseDay(text) ?? 'Use a real date as YYYY-MM-DD.'
}

export function DateTool() {
  const [birth, setBirth] = useState('2008-02-29')
  const [on, setOn] = useState('2026-02-28')
  const [a, setA] = useState('2026-01-31')
  const [b, setB] = useState('2026-12-19')
  const [n, setN] = useState('1')
  const [start, setStart] = useState('2026-01-01')
  const [end, setEnd] = useState('2026-12-31')

  const birthDay = dayOrError(birth)
  const onDay = dayOrError(on)
  const age = typeof birthDay === 'number' && typeof onDay === 'number' ? ageOn(birthDay, onDay) : null
  const aDay = dayOrError(a)
  const bDay = dayOrError(b)
  const count = Number.isInteger(Number(n)) && n.trim() !== '' ? Number(n) : null
  const period = periodBoundaries(start, end)

  return (
    <div className="space-y-5">
      <Section title="Age on a date">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Birth date" value={birth} onChange={setBirth} error={typeof birthDay === 'string' ? birthDay || undefined : undefined} />
          <TextField label="On date (e.g. service date)" value={on} onChange={setOn} error={typeof onDay === 'string' ? onDay || undefined : undefined} />
        </div>
        {typeof birthDay === 'number' && typeof onDay === 'number' && (
          <p role="status">
            {age === null ? 'The date is before the birth date.' : <>Age on {on}: <strong>{age}</strong> full years.</>}
          </p>
        )}
        <p className="text-sm text-slate-600 dark:text-slate-300">
          A 29 February birthday is counted as reached on 1 March in other years. Systems differ here: check the requirement
          and test 28 February, 29 February and 1 March.
        </p>
      </Section>

      <Section title="Between two dates, and adding days or months">
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField label="Date A" value={a} onChange={setA} error={typeof aDay === 'string' ? aDay || undefined : undefined} />
          <TextField label="Date B" value={b} onChange={setB} error={typeof bDay === 'string' ? bDay || undefined : undefined} />
          <TextField label="Days or months to add to A" value={n} onChange={setN} error={count === null ? 'Enter a whole number, e.g. 30 or -1.' : undefined} />
        </div>
        {typeof aDay === 'number' && (
          <ul className="list-disc space-y-1 pl-5">
            <li>Date A is a {weekday(aDay)}.</li>
            {typeof bDay === 'number' && (
              <li>
                From A to B: <strong>{bDay - aDay}</strong> days ({bDay - aDay + 1} if both dates count).
              </li>
            )}
            {count !== null && (
              <>
                <li>
                  A + {count} days: <Mono>{showDay(aDay + count)}</Mono> ({weekday(aDay + count)})
                </li>
                <li>
                  A + {count} months: <Mono>{showDay(addMonths(aDay, count).day)}</Mono>
                  {addMonths(aDay, count).clamped && ' — moved to the last day of the month, which systems handle differently'}
                </li>
              </>
            )}
          </ul>
        )}
      </Section>

      <Section title="Test dates for a period (coverage, promo, validity)">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Start date (included)" value={start} onChange={setStart} />
          <TextField label="End date (included)" value={end} onChange={setEnd} />
        </div>
        {!period.ok ? (
          <Notice tone="error">{period.error}</Notice>
        ) : (
          <>
            <Table
              caption="Period boundary dates"
              head={['Date', 'Day', 'Expected', 'Why']}
              rows={period.value.map((r) => [<Mono key="d">{r.date}</Mono>, r.weekday, r.expected, r.why])}
            />
            <CopyButton
              label="Copy as CSV"
              text={toCsv([['Date', 'Day', 'Expected', 'Why'], ...period.value.map((r) => [r.date, r.weekday, r.expected, r.why])])}
            />
          </>
        )}
      </Section>
    </div>
  )
}

// ---- Pairwise ------------------------------------------------------------------------------

const PAIRWISE_EXAMPLE = `Plan: Gold, Silver, Bronze
Role: Clerk, Nurse, Admin
Channel: Web, Mobile
Service date: Past, Today, Future`

export function PairwiseTool() {
  const [text, setText] = useState(PAIRWISE_EXAMPLE)
  const params = useMemo(() => parseParameters(text), [text])
  const rows = useMemo(() => (params.ok ? pairwise(params.value) : []), [params])
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-700 dark:text-slate-300">
        One parameter per line as <Mono>Name: value, value</Mono>. You get the fewest rows found where every pair of
        values still meets at least once. Add rows by hand for combinations the business says are risky.
      </p>
      <TextField label="Parameters" value={text} onChange={setText} multiline rows={6} />
      {!params.ok ? (
        <Notice tone="error">{params.error}</Notice>
      ) : (
        <>
          <p role="status">
            <strong>{rows.length}</strong> rows instead of {fullCombinationCount(params.value).toLocaleString('en')} for
            every combination.
          </p>
          <Table
            caption="Pairwise combinations"
            head={['#', ...params.value.map((p) => p.name)]}
            rows={rows.map((r, i) => [i + 1, ...r.map((v, p) => params.value[p].values[v])])}
          />
          <CopyButton
            label="Copy as CSV"
            text={toCsv([
              ['#', ...params.value.map((p) => p.name)],
              ...rows.map((r, i) => [i + 1, ...r.map((v, p) => params.value[p].values[v])]),
            ])}
          />
        </>
      )}
    </div>
  )
}

// ---- Edge-case inputs and length check ------------------------------------------------------

const visible = (s: string) =>
  s === ''
    ? '(empty)'
    : s.length > 60
      ? `${s.slice(0, 20)}… (${[...s].length} characters)`
      : s.replace(/ /g, '·').replace(/\t/g, '→').replace(/\n/g, '↵').replace(/\u200b/g, '[ZWSP]')

export function EdgeInputsTool() {
  const [limit, setLimit] = useState('50')
  const [text, setText] = useState('')
  const max = Number(limit)
  const valid = Number.isInteger(max) && max >= 1 && max <= 10000
  const inputs = useMemo(() => (valid ? edgeInputs(max) : []), [valid, max])
  const stats = textStats(text)
  return (
    <div className="space-y-5">
      <Section title="Inputs to try">
        <TextField
          label="Field's maximum length"
          value={limit}
          onChange={setLimit}
          error={valid ? undefined : 'Enter a whole number from 1 to 10000.'}
          help="Spaces show as ·, tabs as →, new lines as ↵. Copy gives the real value."
        />
        <Table
          caption="Edge-case inputs"
          head={['Group', 'Case', 'Value', '']}
          rows={inputs.map((x) => [
            x.group,
            x.label,
            <Mono key="v">{visible(x.value)}</Mono>,
            <CopyButton key="c" text={x.value} label="Copy" />,
          ])}
        />
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Try these only in test environments you are allowed to test. The script and quote cases check that input is
          shown as text, not run.
        </p>
      </Section>
      <Section title="Check a text's length">
        <TextField label="Text to check" value={text} onChange={setText} multiline rows={3} />
        <ul className="grid gap-1 text-sm sm:grid-cols-2">
          <li>Characters: <strong>{stats.characters}</strong></li>
          <li>UTF-16 units (what browsers' maxlength counts): <strong>{stats.utf16Units}</strong></li>
          <li>Bytes in UTF-8 (what many databases count): <strong>{stats.utf8Bytes}</strong></li>
          <li>Words: <strong>{stats.words}</strong> · Lines: <strong>{stats.lines}</strong></li>
          <li>Non-ASCII characters: <strong>{stats.nonAscii}</strong></li>
          <li>Space at start or end: <strong>{stats.leadingOrTrailingSpace ? 'yes' : 'no'}</strong></li>
        </ul>
        {stats.invisible.length > 0 && (
          <Notice tone="warn">Hidden characters found: {stats.invisible.join(', ')}. They often come from copy and paste.</Notice>
        )}
      </Section>
    </div>
  )
}

// ---- Timestamps ------------------------------------------------------------------------------

export function TimestampTool() {
  const [text, setText] = useState('')
  const result = text.trim() ? convertTimestamp(text) : null
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-64 flex-1">
          <TextField
            label="Timestamp or date"
            value={text}
            onChange={setText}
            help="Unix seconds or milliseconds (from logs and APIs), or an ISO date such as 2026-12-19T08:00:00+08:00."
          />
        </div>
        <Button variant="secondary" onClick={() => setText(String(Math.floor(Date.now() / 1000)))}>
          Now
        </Button>
      </div>
      {result && !result.ok && <Notice tone="error">{result.error}</Notice>}
      {result?.ok && (
        <>
          <p className="text-sm">{result.value.read}</p>
          <Table
            caption="Converted time"
            head={['As', 'Value']}
            rows={[
              ['UTC (ISO)', <Mono key="u">{result.value.utc}</Mono>],
              ['Philippines (Asia/Manila)', result.value.manila],
              ['This computer', result.value.local],
              ['Unix seconds', <Mono key="s">{result.value.epochSeconds}</Mono>],
              ['Unix milliseconds', <Mono key="m">{result.value.epochMillis}</Mono>],
            ]}
          />
        </>
      )}
    </div>
  )
}

// ---- cURL to ticket ----------------------------------------------------------------------------

export function CurlTool() {
  const [text, setText] = useState('')
  const [hide, setHide] = useState(true)
  const parsed = text.trim() ? parseCurl(text) : null
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-700 dark:text-slate-300">
        In browser DevTools (Network tab) or Postman, copy a request as cURL and paste it here. You get readable request
        text for a defect, with tokens, cookies and passwords hidden. Nothing is sent anywhere.
      </p>
      <TextField label="cURL command" value={text} onChange={setText} multiline rows={6} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />
        Hide tokens, cookies, passwords and keys (recommended)
      </label>
      {parsed && !parsed.ok && <Notice tone="error">{parsed.error}</Notice>}
      {parsed?.ok && (
        <>
          {!hide && <Notice tone="warn">Secrets are shown. Do not paste this into a ticket or chat.</Notice>}
          <Output label="Request for the ticket" value={curlForTicket(parsed.value, hide)} />
        </>
      )}
    </div>
  )
}
