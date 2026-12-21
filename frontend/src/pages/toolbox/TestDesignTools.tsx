// Test design tools: boundary values, dates, pairwise, edge-case inputs, test patients.
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react'
import Button from '../../components/Button'
import { SelectField, TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { ageOn, fullCombinationCount, parseDay, parseParameters, showDay, textStats, type Parameter } from '../../lib/qaTools'
import {
  addUnit,
  addWorkdays,
  boundaryCases,
  cleanHidden,
  counterString,
  coveringRows,
  dayInfo,
  DEFAULT_PATIENT_COLUMNS,
  diffYmd,
  edgeCasesFor,
  FIELD_TYPES,
  missingCombinations,
  parseConstraints,
  parseHolidays,
  PATIENT_COLUMNS,
  patientRows,
  periodCases,
  todayLocal,
  toJsonRows,
  toSqlInsert,
  toTsv,
  workdaysBetween,
  type BoundEdge,
  type BoundKind,
  type BvaCase,
  type DateUnit,
  type Expectation,
  type FieldType,
  type PatientColumn,
} from '../../lib/testDesign'
import { syntheticPatients, toCsv } from '../../lib/tools'
import { downloadBlob, markdownTable } from '../../lib/toolsPro'
import { Check, Choice, CopyButton, Facts, Mono, Result, ROW, TD, TH } from './kit'

const EXPECT_STYLE: Record<Expectation | 'Inside' | 'Outside', string> = {
  Accept: 'text-emerald-800 dark:text-emerald-300',
  Inside: 'text-emerald-800 dark:text-emerald-300',
  Reject: 'text-red-700 dark:text-red-300',
  Outside: 'text-red-700 dark:text-red-300',
  Check: 'text-amber-800 dark:text-amber-300',
}

function Expected({ value }: { value: Expectation | 'Inside' | 'Outside' }) {
  return <span className={'font-medium ' + EXPECT_STYLE[value]}>{value}</span>
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-slate-200 pt-4 first:border-t-0 first:pt-0 dark:border-slate-800">
      <h3 className="font-semibold">{title}</h3>
      {children}
    </section>
  )
}

function Table({ caption, head, rows, visibleCaption }: { caption: string; head: ReactNode[]; rows: ReactNode[][]; visibleCaption?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className={visibleCaption ? 'pb-1 text-left font-medium' : 'sr-only'}>{caption}</caption>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className={TH}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={ROW}>
              {r.map((c, j) => (
                <td key={j} className={TD}>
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

type ExportFormat = 'csv' | 'markdown' | 'cases'

/** Copy or download a table as CSV, Markdown or numbered test cases. */
function Exporter({ name, head, rows, cases }: { name: string; head: string[]; rows: string[][]; cases: string[] }) {
  const [fmt, setFmt] = useState<ExportFormat>('csv')
  const text =
    fmt === 'csv' ? toCsv([head, ...rows]) : fmt === 'markdown' ? markdownTable(head, rows) : cases.map((c, i) => `TC-${String(i + 1).padStart(2, '0')}  ${c}`).join('\n')
  const ext = fmt === 'csv' ? 'csv' : fmt === 'markdown' ? 'md' : 'txt'
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Choice
        legend="Export as"
        value={fmt}
        onChange={setFmt}
        options={[
          { value: 'csv', label: 'CSV' },
          { value: 'markdown', label: 'Markdown' },
          { value: 'cases', label: 'Test cases' },
        ]}
      />
      <CopyButton text={text} label={`Copy ${name}`} />
      <Button variant="secondary" className="px-2 py-1" onClick={() => downloadBlob(`${name.replace(/\W+/g, '-')}.${ext}`, text, fmt === 'csv' ? 'text/csv' : 'text/plain')}>
        Download
      </Button>
    </div>
  )
}

// ---- Boundary values ---------------------------------------------------------------------------

const KIND_HELP: Record<BoundKind, string> = {
  number: 'For an allowed range such as quantity 1–30 or amount 0.01–9,999.99. Step is the smallest change: 1 for whole numbers, 0.01 for money.',
  length: 'For a text field with a shortest and longest length, such as a name of 2–50 characters. Values are counter strings: each * sits at the position its number names, so a cut-off shows exactly where.',
  date: 'For a date that must fall in a range, such as a service date within the last 365 days. Use YYYY-MM-DD.',
}
const KIND_DEFAULTS: Record<BoundKind, [string, string]> = { number: ['1', '30'], length: ['2', '50'], date: ['2026-01-01', '2026-12-31'] }

export function BoundaryTool() {
  const [kind, setKind] = useState<BoundKind>('number')
  const [min, setMin] = useState('1')
  const [max, setMax] = useState('30')
  const [step, setStep] = useState('1')
  const [minEdge, setMinEdge] = useState<BoundEdge>('inclusive')
  const [maxEdge, setMaxEdge] = useState<BoundEdge>('inclusive')
  const [points, setPoints] = useState<'2' | '3'>('3')
  const result = useMemo(() => boundaryCases({ kind, min, max, step, minEdge, maxEdge, points: points === '3' ? 3 : 2 }), [kind, min, max, step, minEdge, maxEdge, points])
  const edgeOptions = [
    { value: 'inclusive' as const, label: 'Allowed' },
    { value: 'exclusive' as const, label: 'Not allowed' },
  ]
  const all: BvaCase[] = result.ok ? [...result.value.cases, ...result.value.extras] : []
  const cell = (c: BvaCase) => (kind === 'length' && c.value.length > 0 && c.display !== c.value ? c.display : c.value === '' ? '(empty)' : c.display)

  return (
    <div className="space-y-4">
      <Choice
        legend="Field type"
        value={kind}
        onChange={(k) => {
          setKind(k)
          setMin(KIND_DEFAULTS[k][0])
          setMax(KIND_DEFAULTS[k][1])
          setMinEdge('inclusive')
          setMaxEdge('inclusive')
        }}
        options={[
          { value: 'number', label: 'Number' },
          { value: 'length', label: 'Text length' },
          { value: 'date', label: 'Date' },
        ]}
      />
      <p className="text-sm text-slate-700 dark:text-slate-300">{KIND_HELP[kind]}</p>
      <div className={'grid gap-3 ' + (kind === 'number' ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
        <TextField label="Minimum allowed" value={min} onChange={setMin} />
        <TextField label="Maximum allowed" value={max} onChange={setMax} />
        {kind === 'number' && <TextField label="Step" value={step} onChange={setStep} />}
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <Choice legend="The minimum itself is" value={minEdge} onChange={setMinEdge} options={edgeOptions} />
        <Choice legend="The maximum itself is" value={maxEdge} onChange={setMaxEdge} options={edgeOptions} />
        <Choice
          legend="Method"
          value={points}
          onChange={setPoints}
          options={[
            { value: '2', label: '2-value' },
            { value: '3', label: '3-value' },
          ]}
        />
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        "Not allowed" is for rules like "more than 0" or "less than 100". 3-value also tests the value just inside each edge, which catches more off-by-one mistakes.
      </p>
      {!result.ok ? (
        <Notice tone="error">{result.error}</Notice>
      ) : (
        <>
          <Facts items={[`Allowed: ${result.value.allowed}`, `${result.value.cases.length} boundary values`, `${result.value.extras.length} other inputs`]} />
          <Table
            caption="Boundary values"
            head={['Value', 'Expected', 'Why', <span key="c" className="sr-only">Copy</span>]}
            rows={result.value.cases.map((c) => [<Mono key="v">{cell(c)}</Mono>, <Expected key="e" value={c.expected} />, c.why, <CopyButton key="c" text={c.value} label="Copy" />])}
          />
          <Table
            caption="Equivalence partitions"
            visibleCaption
            head={['Partition', 'Range', 'Expected']}
            rows={result.value.partitions.map((p) => [p.name, <Mono key="r">{p.range}</Mono>, <Expected key="e" value={p.expected} />])}
          />
          <Table
            caption="Also test"
            visibleCaption
            head={['Value', 'Expected', 'Why', <span key="c" className="sr-only">Copy</span>]}
            rows={result.value.extras.map((c) => [<Mono key="v">{cell(c)}</Mono>, <Expected key="e" value={c.expected} />, c.why, <CopyButton key="c" text={c.value} label="Copy" />])}
          />
          <p className="text-sm text-slate-600 dark:text-slate-300">"Check" means the requirement should say what happens; if it does not, ask before you test.</p>
          <Exporter
            name="boundary values"
            head={['Value', 'Expected', 'Why']}
            rows={all.map((c) => [kind === 'length' ? cell(c) : c.value, c.expected, c.why])}
            cases={all.map((c) => `Enter ${c.value === '' ? 'nothing' : kind === 'length' ? cell(c) : `"${c.value}"`} → expect ${c.expected === 'Check' ? 'what the requirement says' : c.expected === 'Accept' ? 'accepted' : 'rejected with a clear message'} (${c.why})`)}
          />
        </>
      )}
    </div>
  )
}

// ---- Dates ----------------------------------------------------------------------------------------

function useDay(initial: string) {
  const [text, setText] = useState(initial)
  const day = text.trim() ? parseDay(text) : null
  const error = text.trim() && day === null ? 'Use a real date as YYYY-MM-DD.' : undefined
  return { text, setText, day, error }
}

const plural = (n: number, word: string) => `${n} ${word}${Math.abs(n) === 1 ? '' : 's'}`

export function DateTool() {
  const birth = useDay('2008-02-29')
  const on = useDay('2026-02-28')
  const a = useDay('2026-01-31')
  const b = useDay('2026-12-19')
  const [n, setN] = useState('1')
  const [unit, setUnit] = useState<DateUnit | 'workdays'>('months')
  const [holidayText, setHolidayText] = useState('')
  const [start, setStart] = useState('2026-01-01')
  const [end, setEnd] = useState('2026-12-31')
  const [startEdge, setStartEdge] = useState<BoundEdge>('inclusive')
  const [endEdge, setEndEdge] = useState<BoundEdge>('inclusive')

  const holidays = parseHolidays(holidayText)
  const hol = holidays.ok ? holidays.value : new Set<number>()
  const count = /^-?\d+$/.test(n.trim()) ? Number(n) : null
  const period = periodCases(start, end, startEdge, endEdge)
  const age = birth.day !== null && on.day !== null ? ageOn(birth.day, on.day) : undefined
  const exact = birth.day !== null && on.day !== null ? diffYmd(birth.day, on.day) : null
  const info = a.day !== null ? dayInfo(a.day) : null
  const ymd = a.day !== null && b.day !== null ? (a.day <= b.day ? diffYmd(a.day, b.day) : diffYmd(b.day, a.day)) : null
  const added =
    a.day !== null && count !== null
      ? unit === 'workdays'
        ? { day: addWorkdays(a.day, count, hol), clamped: false }
        : addUnit(a.day, count, unit)
      : null

  return (
    <div className="space-y-5">
      <Section title="Age on a date">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Birth date" value={birth.text} onChange={birth.setText} error={birth.error} />
          <TextField label="On date (e.g. service date)" value={on.text} onChange={on.setText} error={on.error} />
        </div>
        {age !== undefined && (
          <p role="status">
            {age === null ? (
              'The date is before the birth date.'
            ) : (
              <>
                Age on {on.text}: <strong>{age}</strong> full years.{' '}
                {exact && <span className="text-slate-700 dark:text-slate-300">Exactly {plural(exact.years, 'year')}, {plural(exact.months, 'month')} and {plural(exact.days, 'day')}.</span>}
              </>
            )}
          </p>
        )}
        <p className="text-sm text-slate-600 dark:text-slate-300">
          A 29 February birthday is counted as reached on 1 March in other years. Systems differ here: check the requirement and test 28 February, 29 February and 1 March.
        </p>
      </Section>

      <Section title="Between two dates">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Date A" value={a.text} onChange={a.setText} error={a.error} />
          <TextField label="Date B" value={b.text} onChange={b.setText} error={b.error} />
        </div>
        {info && a.day !== null && (
          <Facts
            items={[
              `A is a ${info.weekday}`,
              `ISO week ${info.isoWeek}`,
              `day ${info.dayOfYear} of the year`,
              `Q${info.quarter}`,
              `${info.daysInMonth} days in its month`,
              info.leapYear ? 'leap year' : 'not a leap year',
            ]}
          />
        )}
        {a.day !== null && b.day !== null && (
          <ul className="list-disc space-y-1 pl-5">
            <li>
              From A to B: <strong>{b.day - a.day}</strong> days ({b.day - a.day + (b.day >= a.day ? 1 : -1)} if both dates count).
            </li>
            {ymd && (
              <li>
                That is {plural(ymd.years, 'year')}, {plural(ymd.months, 'month')} and {plural(ymd.days, 'day')}, or {(Math.abs(b.day - a.day) / 7).toFixed(1)} weeks.
              </li>
            )}
            <li>
              Working days after A up to B: <strong>{workdaysBetween(a.day, b.day, hol)}</strong> (Monday to Friday{hol.size ? `, minus ${plural(hol.size, 'holiday')}` : ', no holidays listed'}).
            </li>
          </ul>
        )}
      </Section>

      <Section title="Add to a date">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-40">
            <TextField label="Amount to add to A" value={n} onChange={setN} error={count === null ? 'A whole number, e.g. 30 or -1.' : undefined} />
          </div>
          <Choice
            legend="Unit"
            value={unit}
            onChange={setUnit}
            options={[
              { value: 'days', label: 'Days' },
              { value: 'weeks', label: 'Weeks' },
              { value: 'months', label: 'Months' },
              { value: 'years', label: 'Years' },
              { value: 'workdays', label: 'Working days' },
            ]}
          />
        </div>
        {added && a.day !== null && (
          <p role="status">
            A + {count} {unit === 'workdays' ? 'working days' : unit}: <Mono>{showDay(added.day)}</Mono> ({dayInfo(added.day).weekday})
            {added.clamped && ' — moved to the last day of the month, which systems handle differently'}
            {unit === 'workdays' && count === 0 && ' (a weekend or holiday rolls forward to the next working day)'}
          </p>
        )}
      </Section>

      <Section title="Holidays to skip">
        <TextField
          label="Holidays (YYYY-MM-DD, one per line or separated by commas)"
          value={holidayText}
          onChange={setHolidayText}
          multiline
          rows={2}
          error={holidays.ok ? undefined : holidays.error}
          help="Used for working days. Not filled in for you: holiday lists change every year, so paste your company's official list."
        />
      </Section>

      <Section title="Test dates for a period (coverage, promo, validity)">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Start date" value={start} onChange={setStart} />
          <TextField label="End date" value={end} onChange={setEnd} />
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Choice legend="Start date is" value={startEdge} onChange={setStartEdge} options={[{ value: 'inclusive', label: 'Included' }, { value: 'exclusive', label: 'Excluded' }]} />
          <Choice legend="End date is" value={endEdge} onChange={setEndEdge} options={[{ value: 'inclusive', label: 'Included' }, { value: 'exclusive', label: 'Excluded' }]} />
        </div>
        {!period.ok ? (
          <Notice tone="error">{period.error}</Notice>
        ) : (
          <>
            <Table
              caption="Period boundary dates"
              head={['Date', 'Day', 'Expected', 'Why']}
              rows={period.value.map((r) => [<Mono key="d">{r.date}</Mono>, r.weekday, <Expected key="e" value={r.expected} />, r.why])}
            />
            <Exporter
              name="period dates"
              head={['Date', 'Day', 'Expected', 'Why']}
              rows={period.value.map((r) => [r.date, r.weekday, r.expected, r.why])}
              cases={period.value.map((r) => `Use ${r.date} (${r.weekday}) → expect ${r.expected === 'Inside' ? 'inside the period' : 'outside the period'} (${r.why})`)}
            />
          </>
        )}
      </Section>
    </div>
  )
}

// ---- Pairwise -------------------------------------------------------------------------------------

const PAIRWISE_EXAMPLE = `Plan: Gold, Silver, Bronze
Role: Clerk, Nurse, Admin
Channel: Web, Mobile
Service date: Past, Today, Future`

function pairwiseView(text: string, constraintText: string, strength: 2 | 3) {
  const params = parseParameters(text)
  if (!params.ok) return { error: params.error }
  const forbids = parseConstraints(constraintText, params.value)
  if (!forbids.ok) return { error: forbids.error, params: params.value }
  const cover = coveringRows(params.value, strength, forbids.value)
  if (!cover.ok) return { error: cover.error, params: params.value }
  return {
    params: params.value,
    cover: cover.value,
    missing: missingCombinations(params.value, cover.value.rows, cover.value.strength, forbids.value),
  }
}

export function PairwiseTool() {
  const [text, setText] = useState(PAIRWISE_EXAMPLE)
  const [constraints, setConstraints] = useState('')
  const [strength, setStrength] = useState<'2' | '3'>('2')
  const input = useDeferredValue({ text, constraints, strength })
  const view = useMemo(() => pairwiseView(input.text, input.constraints, input.strength === '3' ? 3 : 2), [input])
  const params: Parameter[] = view.params ?? []
  const what = view.cover?.strength === 3 ? 'triple' : 'pair'
  const table = view.cover ? view.cover.rows.map((r) => r.map((v, p) => params[p].values[v])) : []

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-700 dark:text-slate-300">
        One parameter per line as <Mono>Name: value, value</Mono>. You get few rows in which every pair of values (or every triple, for 3-wise) still meets at least once. Add rows by hand
        for combinations the business says are risky.
      </p>
      <TextField label="Parameters" value={text} onChange={setText} multiline rows={6} />
      <TextField
        label="Never together (optional)"
        value={constraints}
        onChange={setConstraints}
        multiline
        rows={2}
        placeholder="Plan = Bronze & Channel = Mobile"
        help='One rule per line: values that cannot be combined, e.g. "Plan = Bronze & Channel = Mobile". Lines starting with # are ignored.'
      />
      <Choice
        legend="Cover every"
        value={strength}
        onChange={setStrength}
        options={[
          { value: '2', label: 'Pair (2-wise)' },
          { value: '3', label: 'Triple (3-wise)' },
        ]}
      />
      {view.error ? (
        <Notice tone="error">{view.error}</Notice>
      ) : (
        view.cover && (
          <>
            <p role="status">
              <strong>{view.cover.rows.length}</strong> rows instead of {fullCombinationCount(params).toLocaleString('en')} for every combination.
            </p>
            <Facts
              items={[
                `${(view.cover.total - view.cover.excluded - view.cover.impossible.length).toLocaleString('en')} ${what}s covered`,
                view.cover.excluded > 0 && `${view.cover.excluded} left out by the rules`,
                view.missing === 0 ? `checked: every ${what} appears at least once` : `${view.missing} ${what}s missing`,
              ]}
            />
            {view.cover.impossible.length > 0 && (
              <Notice tone="warn" title="Some combinations cannot appear">
                Your rules block every row that could contain: {view.cover.impossible.slice(0, 5).join('; ')}
                {view.cover.impossible.length > 5 && ` and ${view.cover.impossible.length - 5} more`}. Check the rules.
              </Notice>
            )}
            <div tabIndex={0} className="max-h-[36rem] overflow-auto">
              <Table caption="Pairwise combinations" head={['#', ...params.map((p) => p.name)]} rows={table.map((r, i) => [i + 1, ...r])} />
            </div>
            <Exporter
              name="combinations"
              head={['#', ...params.map((p) => p.name)]}
              rows={table.map((r, i) => [String(i + 1), ...r])}
              cases={table.map((r) => r.map((v, p) => `${params[p].name} = ${v}`).join(', '))}
            />
          </>
        )
      )}
    </div>
  )
}

// ---- Edge-case inputs, generators and length check ----------------------------------------------

const visible = (s: string) =>
  s === ''
    ? '(empty)'
    : s.length > 60
      ? `${s.slice(0, 24)}… (${[...s].length} characters)`
      : s.replace(/ /g, '·').replace(/\t/g, '→').replace(/\n/g, '↵').replace(/\u200b/g, '[ZWSP]').replace(/\u00a0/g, '[NBSP]')

const marked = (s: string) =>
  s
    .replace(/\u200b/g, '⟦ZWSP⟧')
    .replace(/\u00a0/g, '⟦NBSP⟧')
    .replace(/\ufeff/g, '⟦BOM⟧')
    .replace(/[\u200c\u200d\u2060]/g, '⟦ZW⟧')
    .replace(/\t/g, '→')
    .replace(/^ +| +$/gm, (m) => '·'.repeat(m.length))

export function EdgeInputsTool() {
  const [type, setType] = useState<FieldType>('text')
  const [limit, setLimit] = useState('50')
  const [group, setGroup] = useState('')
  const [gen, setGen] = useState<'counter' | 'repeat'>('counter')
  const [genLength, setGenLength] = useState('100')
  const [genChar, setGenChar] = useState('a')
  const [text, setText] = useState('')
  const max = Number(limit)
  const valid = Number.isInteger(max) && max >= 1 && max <= 10000
  const cases = useMemo(() => edgeCasesFor(type, valid ? max : 50), [type, valid, max])
  const groups = [...new Set(cases.map((c) => c.group))]
  const shown = cases.filter((c) => !group || c.group === group)
  const stats = textStats(text)
  const len = Number(genLength)
  const genOk = Number.isInteger(len) && len >= 0 && len <= 1_000_000
  const generated = !genOk ? '' : gen === 'counter' ? counterString(len) : [...(genChar || 'a')][0].repeat(len)
  const usesLength = type === 'text' || type === 'name'

  return (
    <div className="space-y-5">
      <Section title="Inputs to try">
        <div className="flex flex-wrap items-end gap-4">
          <SelectField label="Field type" value={type} onChange={(v) => (setType(v as FieldType), setGroup(''))} options={FIELD_TYPES} />
          {usesLength && (
            <div className="w-56">
              <TextField label="Field's maximum length" value={limit} onChange={setLimit} error={valid ? undefined : 'A whole number from 1 to 10000.'} />
            </div>
          )}
          <SelectField label="Show" value={group} onChange={setGroup} options={[{ value: '', label: `All groups (${cases.length})` }, ...groups.map((g) => ({ value: g, label: g }))]} />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300">Spaces show as ·, tabs as →, new lines as ↵. Copy gives the real value. Long values are counter strings.</p>
        <Table
          caption="Edge-case inputs"
          head={['Group', 'Case', 'Value', 'Expected', <span key="c" className="sr-only">Copy</span>]}
          rows={shown.map((x) => [x.group, x.label, <Mono key="v">{visible(x.value)}</Mono>, <Expected key="e" value={x.expected} />, <CopyButton key="c" text={x.value} label="Copy" />])}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            className="px-2 py-1"
            onClick={() => downloadBlob(`edge-inputs-${type}.csv`, toCsv([['Group', 'Case', 'Value', 'Expected'], ...shown.map((x) => [x.group, x.label, x.value, x.expected])]), 'text/csv')}
          >
            Download CSV
          </Button>
          <CopyButton text={markdownTable(['Group', 'Case', 'Value', 'Expected'], shown.map((x) => [x.group, x.label, visible(x.value), x.expected]))} label="Copy as Markdown table" />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          "Check" means the requirement should decide. Try these only in test environments you are allowed to test; emails use the reserved example.test domain so no real mailbox
          is reached.
        </p>
      </Section>

      <Section title="Generate test text">
        <div className="flex flex-wrap items-end gap-4">
          <Choice
            legend="Kind"
            value={gen}
            onChange={setGen}
            options={[
              { value: 'counter', label: 'Counter string' },
              { value: 'repeat', label: 'Repeat a character' },
            ]}
          />
          <div className="w-40">
            <TextField label="Length" value={genLength} onChange={setGenLength} error={genOk ? undefined : '0 to 1000000.'} />
          </div>
          {gen === 'repeat' && (
            <div className="w-40">
              <TextField label="Character" value={genChar} onChange={setGenChar} />
            </div>
          )}
        </div>
        {gen === 'counter' && (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Each * sits at the position its number names (<Mono>*3*5*7*10*</Mono>), so when a field cuts the text off, the last number tells you the length it kept.
          </p>
        )}
        {genOk && (
          <Result label="Generated text" copy={false} value={generated.length > 20_000 ? generated.slice(0, 20_000) + `… (shown: first 20000 of ${generated.length}; Copy and Download give all)` : generated}>
            <CopyButton text={generated} label="Copy generated text" />
            <Button variant="secondary" className="px-2 py-1" onClick={() => downloadBlob(`text-${len}.txt`, generated, 'text/plain')}>
              Download .txt
            </Button>
          </Result>
        )}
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
        {usesLength && valid && text && (
          <p className="text-sm">
            Against the limit of {max}:{' '}
            {[
              ['characters', stats.characters],
              ['UTF-16 units', stats.utf16Units],
              ['bytes', stats.utf8Bytes],
            ].map(([k, v], i) => (
              <span key={String(k)}>
                {i > 0 && ' · '}
                {k} {Number(v) > max ? <strong className="text-red-700 dark:text-red-300">{Number(v) - max} over</strong> : <span>{max - Number(v)} left</span>}
              </span>
            ))}
          </p>
        )}
        {stats.invisible.length > 0 && (
          <>
            <Notice tone="warn">Hidden characters found: {stats.invisible.join(', ')}. They often come from copy and paste.</Notice>
            <Result label="Shown with hidden characters marked" copy={false} value={marked(text)}>
              <CopyButton text={cleanHidden(text)} label="Copy without hidden characters" />
            </Result>
          </>
        )}
      </Section>
    </div>
  )
}

// ---- Test patients ------------------------------------------------------------------------------------

type PatientFormat = 'csv' | 'tsv' | 'json' | 'sql' | 'markdown'
const FORMAT_INFO: Record<PatientFormat, { label: string; ext: string; mime: string }> = {
  csv: { label: 'CSV', ext: 'csv', mime: 'text/csv' },
  tsv: { label: 'TSV (paste into Excel)', ext: 'tsv', mime: 'text/tab-separated-values' },
  json: { label: 'JSON', ext: 'json', mime: 'application/json' },
  sql: { label: 'SQL INSERT', ext: 'sql', mime: 'text/plain' },
  markdown: { label: 'Markdown', ext: 'md', mime: 'text/markdown' },
}

export function SyntheticTool() {
  const [count, setCount] = useState('20')
  const [seed, setSeed] = useState('1')
  const [edge, setEdge] = useState(true)
  const asOfDay = useDay(showDay(todayLocal()))
  const [columns, setColumns] = useState<PatientColumn[]>(DEFAULT_PATIENT_COLUMNS)
  const [fmt, setFmt] = useState<PatientFormat>('csv')
  const [table, setTable] = useState('test_patients')
  const n = Math.max(1, Math.min(Number(count) || 1, 1000))
  const base = useMemo(() => syntheticPatients(n, Number(seed) || 1, edge), [n, seed, edge])
  const cols = useMemo(() => PATIENT_COLUMNS.filter((c) => columns.includes(c)), [columns])
  const rows = useMemo(() => patientRows(base, cols, asOfDay.day ?? todayLocal()), [base, cols, asOfDay.day])
  const out =
    fmt === 'csv'
      ? toCsv([cols, ...rows])
      : fmt === 'tsv'
        ? toTsv(cols, rows)
        : fmt === 'json'
          ? toJsonRows(cols, rows)
          : fmt === 'sql'
            ? toSqlInsert(table || 'test_patients', cols, rows)
            : markdownTable(cols, rows)
  const toggle = (c: PatientColumn) => setColumns((cur) => (cur.includes(c) ? (cur.length > 1 ? cur.filter((x) => x !== c) : cur) : [...cur, c]))

  return (
    <div className="space-y-4">
      <Notice>
        Invented test patients: names start with “Test Patient”, IDs with TEST-, emails use the reserved example.test domain. With edge cases on, the first rows are a leap-day birth date,
        an apostrophe and accent in the name, no plan, and a birth date of today.
      </Notice>
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField label="How many (max 1000)" value={count} onChange={setCount} />
        <TextField label="Seed" value={seed} onChange={setSeed} help="Same seed, same data." />
        <TextField label="Age and plan status as of" value={asOfDay.text} onChange={asOfDay.setText} error={asOfDay.error} />
      </div>
      <Check label="Start with edge-case rows" checked={edge} onChange={setEdge} />
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
        <legend className="mb-1 text-sm font-medium">Columns</legend>
        {PATIENT_COLUMNS.map((c) => (
          <Check key={c} label={c} checked={columns.includes(c)} onChange={() => toggle(c)} />
        ))}
      </fieldset>
      <div className="flex flex-wrap items-end gap-4">
        <Choice legend="Format" value={fmt} onChange={setFmt} options={(Object.keys(FORMAT_INFO) as PatientFormat[]).map((k) => ({ value: k, label: FORMAT_INFO[k].label.split(' (')[0] }))} />
        {fmt === 'sql' && (
          <div className="w-56">
            <TextField label="Table name" value={table} onChange={setTable} />
          </div>
        )}
      </div>
      <Table caption={`Preview: first ${Math.min(10, rows.length)} of ${rows.length} rows`} visibleCaption head={cols} rows={rows.slice(0, 10).map((r) => r.map((v) => v || '—'))} />
      <Result label={FORMAT_INFO[fmt].label.split(' (')[0]} value={out} filename={`test-patients.${FORMAT_INFO[fmt].ext}`} mime={FORMAT_INFO[fmt].mime} />
    </div>
  )
}
