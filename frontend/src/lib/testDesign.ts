/**
 * Test design helpers for the Toolbox: boundary values for numbers, text length and dates,
 * working days, pairwise / 3-wise with constraints, field-specific edge inputs, counter strings.
 * Pure functions, no network. Unit-tested in tests/testDesign.test.ts.
 */
import { addMonths, ageOn, parseDay, showDay, weekday, type Parameter } from './qaTools'
import { mulberry32, type Result } from './tools'

// ---- Boundary values ----------------------------------------------------------------------

export type BoundKind = 'number' | 'length' | 'date'
export type BoundEdge = 'inclusive' | 'exclusive'
export type Expectation = 'Accept' | 'Reject' | 'Check'

export interface BvaOptions {
  kind: BoundKind
  min: string
  max: string
  /** Smallest change for numbers (1, 0.01 …). Ignored for length and dates. */
  step?: string
  minEdge?: BoundEdge
  maxEdge?: BoundEdge
  /** 2-value: each boundary and its outside neighbour. 3-value: also the inside neighbour. */
  points?: 2 | 3
}

export interface BvaCase {
  /** What to type or paste. */
  value: string
  /** Short form for the table (long text shown as its length). */
  display: string
  expected: Expectation
  why: string
}

export interface Partition {
  name: string
  range: string
  expected: Expectation
}

export interface BvaResult {
  cases: BvaCase[]
  partitions: Partition[]
  /** Other inputs worth one test each: wrong type, empty, extra decimals… */
  extras: BvaCase[]
  /** The allowed range after applying inclusive/exclusive edges, in words. */
  allowed: string
}

function places(text: string): number {
  const m = text.trim().match(/\.(\d+)$/)
  return m ? m[1].length : 0
}

/** "Counter string": each * sits at the position named by the number before it ("*3*5*7*10*"), so a cut-off shows where. */
export function counterString(length: number): string {
  const n = Math.max(0, Math.min(Math.floor(length) || 0, 1_000_000))
  const parts: string[] = []
  let pos = n
  while (pos > 0) {
    const marker = `${pos}*`
    if (marker.length > pos) {
      parts.push('*'.repeat(pos))
      break
    }
    parts.push(marker)
    pos -= marker.length
  }
  return parts.reverse().join('')
}

function dedupe(rows: BvaCase[]): BvaCase[] {
  const seen = new Set<string>()
  return rows.filter((r) => (seen.has(r.value) ? false : (seen.add(r.value), true)))
}

/** Boundary-value and equivalence-partition cases for a number range, a text length or a date range. */
export function boundaryCases(o: BvaOptions): Result<BvaResult> {
  const minEdge = o.minEdge ?? 'inclusive'
  const maxEdge = o.maxEdge ?? 'inclusive'
  const three = (o.points ?? 3) === 3

  // Everything is worked out on whole numbers (scaled numbers, lengths or day numbers).
  let lo: number
  let hi: number
  let unit = 1
  let show: (n: number) => string
  let value: (n: number) => string = (n) => show(n)
  let display: (n: number) => string = (n) => show(n)
  let scale = 1
  let dp = 0

  if (o.kind === 'number') {
    const num = /^-?\d+(\.\d+)?$/
    const step = (o.step ?? '1').trim()
    for (const [name, v] of [['Minimum', o.min], ['Maximum', o.max], ['Step', step]] as const)
      if (!num.test(v.trim())) return { ok: false, error: `${name} must be a number, for example 0, 30 or 0.01.` }
    dp = Math.max(places(o.min), places(o.max), places(step))
    if (dp > 6) return { ok: false, error: 'Use at most 6 decimal places.' }
    scale = 10 ** dp
    const toInt = (t: string) => Math.round(Number(t) * scale)
    lo = toInt(o.min)
    hi = toInt(o.max)
    unit = toInt(step)
    if (unit <= 0) return { ok: false, error: 'Step must be greater than 0.' }
    if ((hi - lo) % unit !== 0) return { ok: false, error: 'The range is not a whole number of steps; check the minimum, maximum and step.' }
    show = (n) => (n / scale).toFixed(dp)
  } else if (o.kind === 'length') {
    if (!/^\d+$/.test(o.min.trim()) || !/^\d+$/.test(o.max.trim()))
      return { ok: false, error: 'Lengths must be whole numbers, for example 1 and 50.' }
    lo = Number(o.min)
    hi = Number(o.max)
    if (hi > 100_000) return { ok: false, error: 'Use a maximum length of at most 100000.' }
    show = (n) => String(n)
    value = (n) => counterString(n)
    display = (n) => `${n} character${n === 1 ? '' : 's'}`
  } else {
    const a = parseDay(o.min)
    const b = parseDay(o.max)
    if (a === null || b === null) return { ok: false, error: 'Enter real dates as YYYY-MM-DD.' }
    lo = a
    hi = b
    show = (n) => showDay(n)
    display = (n) => `${showDay(n)} (${weekday(n).slice(0, 3)})`
  }

  // Exclusive edges move the allowed range in by one unit.
  if (minEdge === 'exclusive') lo += unit
  if (maxEdge === 'exclusive') hi -= unit
  if (lo > hi)
    return {
      ok: false,
      error:
        minEdge === 'inclusive' && maxEdge === 'inclusive'
          ? 'Minimum must not be greater than maximum.'
          : 'No value is allowed: with these edges the range is empty.',
    }
  const name = o.kind === 'length' ? 'length' : o.kind === 'date' ? 'date' : 'value'
  const mid = lo + Math.floor((hi - lo) / unit / 2) * unit
  const points: [number, Expectation, string][] = [
    [lo - unit, 'Reject', `Just below the lowest allowed ${name}`],
    [lo, 'Accept', `Lowest allowed ${name}`],
    ...(three ? [[lo + unit, 'Accept', `Just above the lowest allowed ${name}`] as [number, Expectation, string]] : []),
    [mid, 'Accept', `A normal ${name} in the middle`],
    ...(three ? [[hi - unit, 'Accept', `Just below the highest allowed ${name}`] as [number, Expectation, string]] : []),
    [hi, 'Accept', `Highest allowed ${name}`],
    [hi + unit, 'Reject', `Just above the highest allowed ${name}`],
  ]
  const kept = dedupe(
    points
      .filter(([n, expected]) => !(o.kind === 'length' && n < 0) && (expected === 'Reject' || (n >= lo && n <= hi)))
      .map(([n, expected, why]) => ({ value: value(n), display: display(n), expected, why })),
  )

  const allowed = lo === hi ? `only ${show(lo)}` : `${show(lo)} to ${show(hi)}`
  const partitions: Partition[] = [
    ...(o.kind === 'length' && lo === 0 ? [] : [{ name: `Below the range`, range: `${o.kind === 'length' ? '0' : '…'} to ${show(lo - unit)}`, expected: 'Reject' as const }]),
    { name: 'In the range', range: allowed, expected: 'Accept' },
    { name: 'Above the range', range: `${show(hi + unit)} to …`, expected: 'Reject' },
  ]

  const extras: BvaCase[] = []
  const x = (value: string, expected: Expectation, why: string, shown = value) => extras.push({ value, display: shown, expected, why })
  if (o.kind === 'number') {
    x('', 'Check', 'Empty: required, or allowed and saved as nothing?', '(empty)')
    x('abc', 'Reject', 'Letters instead of a number')
    x(`${show(mid)}${dp ? '' : '.'}5`, 'Reject', dp ? 'One more decimal place than the step allows' : 'A decimal where only whole numbers are allowed')
    if (lo >= 0) x(`-${show(Math.max(unit, lo === 0 ? unit : lo))}`, 'Reject', 'A negative number')
    x(` ${show(mid)} `, 'Check', 'Spaces around a valid value: trimmed or rejected?', `·${show(mid)}·`)
    x('99999999999999999999', 'Reject', 'Far too large (also beyond what many systems can store exactly)')
    if (dp === 0 && Math.abs(mid) >= 1000) x(Number(show(mid)).toLocaleString('en'), 'Check', 'With a thousands separator')
  } else if (o.kind === 'length') {
    x(' '.repeat(Math.max(1, Math.min(hi, 50))), 'Check', 'Only spaces: counts as filled in?', `${Math.max(1, Math.min(hi, 50))} spaces`)
    if (hi >= 2) {
      const emoji = '😀'.repeat(Math.floor(hi / 2)) + (hi % 2 ? 'a' : '')
      x(emoji, 'Check', `${[...emoji].length} characters but ${emoji.length} UTF-16 units and ${new TextEncoder().encode(emoji).length} bytes: which does the limit count?`, `${Math.floor(hi / 2)} emoji${hi % 2 ? ' + 1 letter' : ''}`)
    }
    x(` ${counterString(Math.max(0, hi - 1))}`, 'Check', 'At the limit with a leading space: is the space counted or trimmed?', `space + ${Math.max(0, hi - 1)} characters`)
  } else {
    const year = new Date(lo * 86_400_000).getUTCFullYear()
    const nonLeap = [year, year + 1, year + 2, year + 3].find((y) => !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)))!
    x(`${nonLeap}-02-29`, 'Reject', 'A date that does not exist (29 February in a non-leap year)')
    x(`${year}-13-01`, 'Reject', 'Month 13')
    x(showDay(mid).split('-').reverse().join('/'), 'Check', 'Day/month/year order instead of YYYY-MM-DD')
    x('', 'Check', 'Empty date', '(empty)')
  }

  return { ok: true, value: { cases: kept, partitions, extras, allowed } }
}

// ---- Dates -----------------------------------------------------------------------------------

export interface DayInfo {
  weekday: string
  isoWeek: number
  dayOfYear: number
  quarter: number
  leapYear: boolean
  daysInMonth: number
}

const isLeap = (y: number) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)

export function dayInfo(day: number): DayInfo {
  const d = new Date(day * 86_400_000)
  const y = d.getUTCFullYear()
  const start = Date.UTC(y, 0, 1) / 86_400_000
  // ISO week: the week with the year's first Thursday is week 1.
  const dow = (d.getUTCDay() + 6) % 7 // Monday = 0
  const thursday = day - dow + 3
  const tYear = new Date(thursday * 86_400_000).getUTCFullYear()
  const isoWeek = Math.floor((thursday - Date.UTC(tYear, 0, 1) / 86_400_000) / 7) + 1
  return {
    weekday: weekday(day),
    isoWeek,
    dayOfYear: day - start + 1,
    quarter: Math.floor(d.getUTCMonth() / 3) + 1,
    leapYear: isLeap(y),
    daysInMonth: new Date(Date.UTC(y, d.getUTCMonth() + 1, 0)).getUTCDate(),
  }
}

/**
 * Years, months and days from a to b (a <= b). An anniversary on a day the month does not have
 * (29 February, 31st) counts as reached the day after that month's last day, the same rule as ageOn.
 */
export function diffYmd(a: number, b: number): { years: number; months: number; days: number } | null {
  if (b < a) return null
  const reached = (m: number) => {
    const r = addMonths(a, m)
    return r.clamped ? r.day + 1 : r.day
  }
  let months = 0
  while (reached(months + 1) <= b) months++
  const days = b - reached(months)
  return { years: Math.floor(months / 12), months: months % 12, days }
}

export type DateUnit = 'days' | 'weeks' | 'months' | 'years'

export function addUnit(day: number, n: number, unit: DateUnit): { day: number; clamped: boolean } {
  if (unit === 'days') return { day: day + n, clamped: false }
  if (unit === 'weeks') return { day: day + 7 * n, clamped: false }
  return addMonths(day, unit === 'years' ? 12 * n : n)
}

/** Holiday list: dates as YYYY-MM-DD separated by new lines, commas or spaces. */
export function parseHolidays(text: string): Result<Set<number>> {
  const out = new Set<number>()
  for (const raw of text.split(/[\s,;]+/)) {
    if (!raw) continue
    const d = parseDay(raw)
    if (d === null) return { ok: false, error: `"${raw}" is not a date as YYYY-MM-DD.` }
    out.add(d)
  }
  return { ok: true, value: out }
}

const isWorkday = (d: number, holidays: Set<number>) => {
  const w = new Date(d * 86_400_000).getUTCDay()
  return w !== 0 && w !== 6 && !holidays.has(d)
}

/** Working days after a, up to and including b (Monday–Friday, minus holidays). Negative if b is earlier. */
export function workdaysBetween(a: number, b: number, holidays: Set<number>): number {
  const [from, to, sign] = a <= b ? [a, b, 1] : [b, a, -1]
  if (to - from > 366 * 200) return NaN
  let n = 0
  for (let d = from + 1; d <= to; d++) if (isWorkday(d, holidays)) n++
  return sign * n
}

/** Move n working days from a (n = 0 rolls a weekend or holiday forward to the next working day). */
export function addWorkdays(a: number, n: number, holidays: Set<number>): number {
  let d = a
  if (n === 0) {
    while (!isWorkday(d, holidays)) d++
    return d
  }
  const dir = n > 0 ? 1 : -1
  let left = Math.min(Math.abs(n), 100_000)
  while (left > 0) {
    d += dir
    if (isWorkday(d, holidays)) left--
  }
  return d
}

export interface DateCaseRow {
  date: string
  weekday: string
  expected: 'Inside' | 'Outside'
  why: string
}

/** Test dates for a period, with optional exclusive edges and the interesting dates inside it. */
export function periodCases(startText: string, endText: string, startEdge: BoundEdge = 'inclusive', endEdge: BoundEdge = 'inclusive'): Result<DateCaseRow[]> {
  const s0 = parseDay(startText)
  const e0 = parseDay(endText)
  if (s0 === null || e0 === null) return { ok: false, error: 'Enter real dates as YYYY-MM-DD.' }
  const s = startEdge === 'exclusive' ? s0 + 1 : s0
  const e = endEdge === 'exclusive' ? e0 - 1 : e0
  if (e < s) return { ok: false, error: 'No day is inside: the end is before the start.' }
  const rows: [number, DateCaseRow['expected'], string][] = [
    [s - 1, 'Outside', startEdge === 'exclusive' ? 'The start date itself (excluded)' : 'Day before the start'],
    [s, 'Inside', 'First day inside'],
    [e, 'Inside', 'Last day inside'],
    [e + 1, 'Outside', endEdge === 'exclusive' ? 'The end date itself (excluded)' : 'Day after the end'],
  ]
  // Dates inside the period that often break date logic.
  for (let d = s; d <= e && d - s < 366 * 5; d++) {
    const dt = new Date(d * 86_400_000)
    if (dt.getUTCMonth() === 1 && dt.getUTCDate() === 29) {
      rows.push([d, 'Inside', '29 February inside the period'])
      break
    }
  }
  const monthEnd = (() => {
    const dt = new Date(s * 86_400_000)
    return Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0) / 86_400_000
  })()
  if (monthEnd > s && monthEnd < e) rows.push([monthEnd, 'Inside', 'First month-end inside (month rollover)'])
  const yearEnd = Date.UTC(new Date(s * 86_400_000).getUTCFullYear(), 11, 31) / 86_400_000
  if (yearEnd > s && yearEnd < e) rows.push([yearEnd, 'Inside', '31 December inside (year rollover)'])
  const seen = new Set<number>()
  return {
    ok: true,
    value: rows
      .filter(([d]) => (seen.has(d) ? false : (seen.add(d), true)))
      .sort((a, b) => a[0] - b[0])
      .map(([d, expected, why]) => ({ date: showDay(d), weekday: weekday(d), expected, why })),
  }
}

// ---- Pairwise / 3-wise with constraints ---------------------------------------------------------

/** A combination that must never appear: parameter index → value index. */
export type Forbid = Map<number, number>

/** Lines like "Plan = Bronze & Channel = Mobile": these values are never tested together. */
export function parseConstraints(text: string, params: Parameter[]): Result<Forbid[]> {
  const out: Forbid[] = []
  const find = (name: string) => params.findIndex((p) => p.name.toLowerCase() === name.trim().toLowerCase())
  for (const [i, raw] of text.split('\n').entries()) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const f: Forbid = new Map()
    for (const part of line.split(/\s*&\s*|\s+and\s+/i)) {
      const m = part.match(/^(.+?)\s*=\s*(.+)$/)
      if (!m) return { ok: false, error: `Constraint line ${i + 1}: write it as "Name = value & Name = value".` }
      const p = find(m[1])
      if (p < 0) return { ok: false, error: `Constraint line ${i + 1}: there is no parameter "${m[1].trim()}".` }
      const v = params[p].values.findIndex((x) => x.toLowerCase() === m[2].trim().toLowerCase())
      if (v < 0) return { ok: false, error: `Constraint line ${i + 1}: "${m[1].trim()}" has no value "${m[2].trim()}".` }
      if (f.has(p) && f.get(p) !== v) return { ok: false, error: `Constraint line ${i + 1}: "${params[p].name}" is named twice with different values.` }
      f.set(p, v)
    }
    if (f.size < 2) return { ok: false, error: `Constraint line ${i + 1}: name at least two parameters.` }
    out.push(f)
  }
  return { ok: true, value: out }
}

export interface CoverResult {
  rows: number[][]
  strength: 2 | 3
  /** All value combinations of `strength` parameters that should be covered. */
  total: number
  /** Combinations left out because a constraint forbids them. */
  excluded: number
  /** Combinations no valid row can contain (only with constraints that block each other). */
  impossible: string[]
}

function* combos(n: number, t: number, start = 0, acc: number[] = []): Generator<number[]> {
  if (acc.length === t) {
    yield acc
    return
  }
  for (let i = start; i < n; i++) yield* combos(n, t, i + 1, [...acc, i])
}

export function tupleCount(params: Parameter[], t: 2 | 3): number {
  let total = 0
  for (const c of combos(params.length, t)) total += c.reduce((n, p) => n * params[p].values.length, 1)
  return total
}

/**
 * Rows in which every combination of `strength` values appears at least once, skipping forbidden
 * combinations. Each row is the best of several candidates (deterministic: same input, same rows).
 */
export function coveringRows(params: Parameter[], strength: 2 | 3 = 2, forbids: Forbid[] = [], seed = 1): Result<CoverResult> {
  const t = Math.min(strength, params.length) as 2 | 3
  const total = tupleCount(params, t)
  if (total > 250_000) return { ok: false, error: `That is ${total.toLocaleString('en')} combinations to cover; use pairs, or fewer values.` }
  const offsets: number[] = []
  let G = 0
  for (const p of params) (offsets.push(G), (G += p.values.length))
  const g = (p: number, v: number) => offsets[p] + v
  const keyOf = (ps: number[], vs: number[]) => ps.reduce((k, p, i) => k * G + g(p, vs[i]), 0)
  const violates = (row: number[]) => forbids.some((f) => [...f].every(([p, v]) => row[p] === v))

  // Every tuple, as [params, values], unless a constraint wholly inside it forbids it.
  const uncovered = new Map<number, [number[], number[]]>()
  let excluded = 0
  for (const ps of combos(params.length, t)) {
    const vs = ps.map(() => 0)
    for (;;) {
      const partial = params.map(() => -1)
      ps.forEach((p, i) => (partial[p] = vs[i]))
      if (forbids.some((f) => [...f].every(([p, v]) => partial[p] === v))) excluded++
      else uncovered.set(keyOf(ps, vs), [ps, [...vs]])
      let i = t - 1
      while (i >= 0 && ++vs[i] === params[ps[i]].values.length) vs[i--] = 0
      if (i < 0) break
    }
  }

  const rnd = mulberry32(seed)
  const allCombos = [...combos(params.length, t)]
  const rowGain = (row: number[]) => {
    let n = 0
    for (const ps of allCombos) if (uncovered.has(keyOf(ps, ps.map((p) => row[p])))) n++
    return n
  }
  // Gain of setting p = v: tuples that include p, all other members already set.
  const gainOf = (row: number[], p: number, v: number) => {
    const set = row.map((x, q) => (x >= 0 && q !== p ? q : -1)).filter((q) => q >= 0)
    let n = 0
    if (t === 2) {
      for (const q of set) if (uncovered.has(q < p ? keyOf([q, p], [row[q], v]) : keyOf([p, q], [v, row[q]]))) n++
    } else {
      for (let a = 0; a < set.length; a++)
        for (let b = a + 1; b < set.length; b++) {
          const ps = [set[a], set[b], p].sort((x, y) => x - y)
          if (uncovered.has(keyOf(ps, ps.map((q) => (q === p ? v : row[q]))))) n++
        }
    }
    return n
  }
  const candidates = total > 20_000 ? 3 : total > 3_000 ? 8 : 24
  const rows: number[][] = []
  const impossible: string[] = []
  const describe = ([ps, vs]: [number[], number[]]) => ps.map((p, i) => `${params[p].name} = ${params[p].values[vs[i]]}`).join(' & ')

  while (uncovered.size) {
    const [firstKey, first] = uncovered.entries().next().value as [number, [number[], number[]]]
    let best: number[] | null = null
    let bestGain = -1
    for (let c = 0; c < candidates; c++) {
      const row = params.map(() => -1)
      first[0].forEach((p, i) => (row[p] = first[1][i]))
      if (violates(row.map((x) => x))) break
      const order = params.map((_, i) => i).filter((p) => row[p] < 0)
      if (c > 0) for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1))
        ;[order[i], order[j]] = [order[j], order[i]]
      }
      let failed = false
      for (const p of order) {
        let pick = -1
        let pickGain = -1
        const nv = params[p].values.length
        const startAt = c > 0 ? Math.floor(rnd() * nv) : 0
        for (let k = 0; k < nv; k++) {
          const v = (startAt + k) % nv
          row[p] = v
          if (violates(row)) continue
          const gain = gainOf(row, p, v)
          if (gain > pickGain) [pick, pickGain] = [v, gain]
        }
        row[p] = pick
        if (pick < 0) {
          failed = true
          break
        }
      }
      if (failed) continue
      const gain = rowGain(row)
      if (gain > bestGain) [best, bestGain] = [[...row], gain]
    }
    if (!best) {
      impossible.push(describe(first))
      uncovered.delete(firstKey)
      continue
    }
    for (const ps of allCombos) uncovered.delete(keyOf(ps, ps.map((p) => best![p])))
    rows.push(best)
  }
  return { ok: true, value: { rows, strength: t, total, excluded, impossible } }
}

/** Check: which combinations of `strength` values (not forbidden) no row contains. */
export function missingCombinations(params: Parameter[], rows: number[][], strength: 2 | 3, forbids: Forbid[] = []): number {
  let missing = 0
  for (const ps of combos(params.length, Math.min(strength, params.length))) {
    const vs = ps.map(() => 0)
    for (;;) {
      const forbidden = forbids.some((f) => [...f].every(([p, v]) => ps.includes(p) && vs[ps.indexOf(p)] === v))
      if (!forbidden && !rows.some((r) => ps.every((p, i) => r[p] === vs[i]))) missing++
      let i = ps.length - 1
      while (i >= 0 && ++vs[i] === params[ps[i]].values.length) vs[i--] = 0
      if (i < 0) break
    }
  }
  return missing
}

// ---- Edge-case inputs by field type --------------------------------------------------------------

export type FieldType = 'text' | 'name' | 'email' | 'number' | 'date' | 'password' | 'url'

export interface EdgeCase {
  group: string
  label: string
  value: string
  expected: Expectation
}

export const FIELD_TYPES: { value: FieldType; label: string }[] = [
  { value: 'text', label: 'Any text' },
  { value: 'name', label: 'Name' },
  { value: 'email', label: 'Email' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'password', label: 'Password' },
  { value: 'url', label: 'URL' },
]

/** Inputs worth trying for a kind of field. `max` is the field's length limit. Emails use the reserved .test domain. */
export function edgeCasesFor(type: FieldType, max: number): EdgeCase[] {
  const n = Math.max(1, Math.min(Math.floor(max) || 1, 10_000))
  const c = (group: string, label: string, value: string, expected: Expectation = 'Check'): EdgeCase => ({ group, label, value, expected })
  const length = [
    c('Length', `${n - 1} characters (one under the limit)`, counterString(n - 1), 'Accept'),
    c('Length', `${n} characters (the limit)`, counterString(n), 'Accept'),
    c('Length', `${n + 1} characters (one over the limit)`, counterString(n + 1), 'Reject'),
  ]
  const blank = [
    c('Empty and spaces', 'Empty', ''),
    c('Empty and spaces', 'One space', ' '),
    c('Empty and spaces', 'Leading and trailing spaces', '  Juan Dela Cruz  '),
    c('Empty and spaces', 'Tab and new line', 'Juan\tDela\nCruz'),
  ]
  const injection = [
    c('Input handling', 'Single quote (SQL)', "' OR '1'='1", 'Check'),
    c('Input handling', 'HTML tag (should show as text)', '<b>bold</b>'),
    c('Input handling', 'Script tag (should show as text, never run)', '<script>alert(1)</script>'),
    c('Input handling', 'Formula (spreadsheet export)', '=SUM(1,2)'),
  ]
  const unicode = [
    c('Unicode', 'Ñ and accents', 'José Peñaranda Ibañez', 'Accept'),
    c('Unicode', 'Emoji (2 UTF-16 units, 4 bytes)', 'Test 😀'),
    c('Unicode', 'Combining accent (looks like é)', 'e\u0301'),
    c('Unicode', 'Right-to-left text', 'مرحبا'),
    c('Unicode', 'Chinese characters', '测试数据'),
    c('Unicode', 'Zero-width space hidden inside', 'ABC\u200b123'),
  ]
  switch (type) {
    case 'name':
      return [
        ...length,
        ...blank,
        c('Names', 'Ñ and accents', 'José Peñaranda Ibañez', 'Accept'),
        c('Names', 'Apostrophe', "Ma. Teresa O'Neil", 'Accept'),
        c('Names', 'Hyphen and suffix', 'Dela Cruz-Santos Jr.', 'Accept'),
        c('Names', 'Single letter', 'Q', 'Accept'),
        c('Names', 'Two-word surname with particle', 'de los Reyes', 'Accept'),
        c('Names', 'All capitals', 'JUAN DELA CRUZ', 'Accept'),
        c('Names', 'Numbers in a name', 'Juan 3rd'),
        c('Names', 'Only punctuation', "--'.", 'Reject'),
        ...injection,
      ]
    case 'email': {
      const local64 = 'a'.repeat(64)
      return [
        c('Valid forms', 'Simple', 'test.patient@example.test', 'Accept'),
        c('Valid forms', 'Plus tag', 'test.patient+claims@example.test', 'Accept'),
        c('Valid forms', 'Subdomain', 'qa@mail.example.test', 'Accept'),
        c('Valid forms', 'Capital letters (same mailbox?)', 'Test.Patient@Example.TEST', 'Accept'),
        c('Valid forms', 'Local part of 64 characters (the limit)', `${local64}@example.test`, 'Accept'),
        c('Invalid forms', 'Local part of 65 characters', `${local64}a@example.test`, 'Reject'),
        c('Invalid forms', 'No @', 'test.patient.example.test', 'Reject'),
        c('Invalid forms', 'Nothing before @', '@example.test', 'Reject'),
        c('Invalid forms', 'Nothing after @', 'test.patient@', 'Reject'),
        c('Invalid forms', 'Two @', 'test@@example.test', 'Reject'),
        c('Invalid forms', 'Two dots in a row', 'test..patient@example.test', 'Reject'),
        c('Invalid forms', 'Dot at the end of the local part', 'test.@example.test', 'Reject'),
        c('Invalid forms', 'Space inside', 'test patient@example.test', 'Reject'),
        c('Check the rule', 'Spaces around (trimmed?)', ' test.patient@example.test ', 'Check'),
        c('Check the rule', 'No dot in the domain', 'test@localhost', 'Check'),
        c('Check the rule', 'Accented letter', 'tëst@example.test', 'Check'),
        ...injection.slice(1, 3),
      ]
    }
    case 'number':
      return [
        c('Number forms', 'Zero', '0', 'Check'),
        c('Number forms', 'Negative zero', '-0', 'Check'),
        c('Number forms', 'Leading zeros', '007', 'Check'),
        c('Number forms', 'Exponent', '1e3', 'Check'),
        c('Number forms', 'Plus sign', '+5', 'Check'),
        c('Number forms', 'Thousands separator', '1,000.00', 'Check'),
        c('Number forms', 'Comma as decimal mark', '1,50', 'Check'),
        c('Number forms', 'Spaces around', ' 5 ', 'Check'),
        c('Not a number', 'Letters', 'abc', 'Reject'),
        c('Not a number', 'NaN', 'NaN', 'Reject'),
        c('Not a number', 'Infinity', 'Infinity', 'Reject'),
        c('Not a number', 'Arabic-Indic digit three', '٣', 'Check'),
        c('Size and precision', 'Beyond exact whole numbers in JavaScript (2^53 + 1)', '9007199254740993', 'Check'),
        c('Size and precision', 'Many decimal places', '0.1234567890123', 'Check'),
        c('Size and precision', 'Very large', '1e308', 'Check'),
        ...blank.slice(0, 2),
      ]
    case 'date':
      return [
        c('Real dates', 'Leap day in a leap year', '2028-02-29', 'Accept'),
        c('Real dates', 'Last day of the year', '2026-12-31', 'Accept'),
        c('Not real dates', '29 February in a non-leap year', '2026-02-29', 'Reject'),
        c('Not real dates', 'Month 13', '2026-13-01', 'Reject'),
        c('Not real dates', 'Day 32', '2026-12-32', 'Reject'),
        c('Not real dates', 'All zeros', '0000-00-00', 'Reject'),
        c('Other formats', 'Day/month/year', '19/12/2026', 'Check'),
        c('Other formats', 'Month/day/year (02/03 is ambiguous)', '02/03/2026', 'Check'),
        c('Other formats', 'With time', '2026-12-19T08:00:00', 'Check'),
        c('Extremes', 'Very old', '1900-01-01', 'Check'),
        c('Extremes', 'Far future', '9999-12-31', 'Check'),
        c('Extremes', 'Before 1970 (negative Unix time)', '1969-12-31', 'Check'),
        ...blank.slice(0, 2),
      ]
    case 'password':
      return [
        c('Length', 'Very short', 'a1!', 'Reject'),
        c('Length', '72 ASCII characters (bcrypt uses only the first 72 bytes)', counterString(72), 'Check'),
        c('Length', '73 characters: does the 73rd still matter?', counterString(73), 'Check'),
        c('Length', '1000 characters (very long input)', counterString(1000), 'Check'),
        c('Characters', 'Only spaces', '        ', 'Check'),
        c('Characters', 'Leading and trailing space (kept or trimmed?)', ' Passw0rd! ', 'Check'),
        c('Characters', 'Accents and emoji', 'Peñá-😀-2026!', 'Check'),
        c('Characters', 'Quotes and backslash', `a"b'c\\d`, 'Check'),
        c('Weak', 'Common password', 'password', 'Reject'),
        c('Weak', 'Same as the user name', '(type the user name)', 'Reject'),
        c('Display', 'Shown in logs or error messages?', 'Check-Logs-0001!', 'Check'),
      ]
    case 'url':
      return [
        c('Valid forms', 'HTTPS', 'https://example.test/path?a=1', 'Accept'),
        c('Valid forms', 'With port', 'https://example.test:8443/', 'Accept'),
        c('Valid forms', 'Encoded space', 'https://example.test/a%20b', 'Accept'),
        c('Check the rule', 'HTTP (not HTTPS)', 'http://example.test/', 'Check'),
        c('Check the rule', 'No scheme', 'example.test/path', 'Check'),
        c('Check the rule', 'Space inside', 'https://example.test/a b', 'Check'),
        c('Check the rule', 'Localhost (could reach internal services)', 'http://127.0.0.1/', 'Check'),
        c('Should be refused', 'javascript: link (must never become a clickable link)', 'javascript:alert(1)', 'Reject'),
        c('Should be refused', 'data: URL', 'data:text/html,<b>x</b>', 'Reject'),
        c('Should be refused', 'Scheme only', 'https://', 'Reject'),
        c('Length', '2,000-character URL', 'https://example.test/' + counterString(1979), 'Check'),
        ...blank.slice(0, 2),
      ]
    default:
      return [
        ...length,
        ...blank,
        ...unicode,
        c('Numbers as text', 'Leading zeros', '007'),
        c('Numbers as text', 'Thousands separator', '1,000.00'),
        ...injection,
        c('Input handling', 'Path characters', '../../etc'),
      ]
  }
}

/** The text without zero-width characters and byte order marks, with no-break spaces as spaces. */
export function cleanHidden(text: string): string {
  return text.replace(/[\u200b\u200c\u200d\u2060\ufeff]/g, '').replace(/\u00a0/g, ' ')
}

// ---- Test patients: extra columns and output formats ------------------------------------------------

export const PATIENT_COLUMNS = ['patient_id', 'name', 'birth_date', 'age', 'sex', 'plan', 'plan_end', 'email', 'status'] as const
export type PatientColumn = (typeof PATIENT_COLUMNS)[number]
export const DEFAULT_PATIENT_COLUMNS: PatientColumn[] = ['patient_id', 'name', 'birth_date', 'sex', 'plan', 'plan_end']

export interface BasePatient {
  patient_id: string
  name: string
  birth_date: string
  sex: string
  plan: string
  plan_end: string
}

/** Add derived columns (age on a date, a reserved-domain email, plan status) and keep the chosen ones. */
export function patientRows(base: BasePatient[], columns: PatientColumn[], asOf: number): string[][] {
  return base.map((p, i) => {
    const birth = parseDay(p.birth_date)
    const end = parseDay(p.plan_end)
    const all: Record<PatientColumn, string> = {
      ...p,
      age: birth === null ? '' : String(ageOn(birth, asOf) ?? ''),
      email: `test.patient${i + 1}@example.test`,
      status: !p.plan ? 'No plan' : end !== null && end < asOf ? 'Expired' : 'Active',
    }
    return columns.map((c) => all[c])
  })
}

const sqlValue = (v: string) => (v === '' ? 'NULL' : /^\d+$/.test(v) && !/^0\d/.test(v) ? v : `'${v.replace(/'/g, "''")}'`)

/** INSERT statements, one per row. Empty cells become NULL. */
export function toSqlInsert(table: string, header: string[], rows: string[][]): string {
  const name = /^[A-Za-z_][A-Za-z0-9_]*$/.test(table) ? table : `"${table.replace(/"/g, '""')}"`
  return rows.map((r) => `INSERT INTO ${name} (${header.join(', ')}) VALUES (${r.map(sqlValue).join(', ')});`).join('\n')
}

export function toJsonRows(header: string[], rows: string[][]): string {
  return JSON.stringify(
    rows.map((r) => Object.fromEntries(header.map((h, i) => [h, h === 'age' && r[i] !== '' ? Number(r[i]) : r[i] === '' ? null : r[i]]))),
    null,
    2,
  )
}

export function toTsv(header: string[], rows: string[][]): string {
  return [header, ...rows].map((r) => r.map((c) => c.replace(/[\t\n\r]/g, ' ')).join('\t')).join('\n')
}

/** Today as a day number in this computer's time zone. */
export function todayLocal(now = new Date()): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000
}
