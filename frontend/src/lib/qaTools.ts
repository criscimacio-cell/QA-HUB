/** QA-specific toolbox logic: pure functions, no network, unit-tested in tests/qaTools.test.ts. */
import type { Result } from './tools'

// ---- Boundary values -------------------------------------------------------------------

export interface BoundaryRow {
  value: string
  expected: 'Accept' | 'Reject'
  why: string
}

function decimals(text: string): number {
  const m = text.trim().match(/\.(\d+)$/)
  return m ? m[1].length : 0
}

/** Boundary-value set for an allowed range [min, max] with a smallest step (1, 0.01 …). */
export function boundaryValues(minText: string, maxText: string, stepText = '1'): Result<BoundaryRow[]> {
  const num = /^-?\d+(\.\d+)?$/
  for (const [name, v] of [['Minimum', minText], ['Maximum', maxText], ['Step', stepText]] as const)
    if (!num.test(v.trim())) return { ok: false, error: `${name} must be a number, for example 0, 30 or 0.01.` }
  const places = Math.max(decimals(minText), decimals(maxText), decimals(stepText))
  if (places > 6) return { ok: false, error: 'Use at most 6 decimal places.' }
  const scale = 10 ** places
  const toInt = (t: string) => Math.round(Number(t) * scale)
  const [min, max, step] = [toInt(minText), toInt(maxText), toInt(stepText)]
  if (step <= 0) return { ok: false, error: 'Step must be greater than 0.' }
  if (min > max) return { ok: false, error: 'Minimum must not be greater than maximum.' }
  if ((max - min) % step !== 0)
    return { ok: false, error: 'The range is not a whole number of steps; check the minimum, maximum and step.' }
  const show = (n: number) => (n / scale).toFixed(places)
  const mid = min + Math.floor((max - min) / step / 2) * step
  const candidates: [number, BoundaryRow['expected'], string][] = [
    [min - step, 'Reject', 'Just below the minimum'],
    [min, 'Accept', 'The minimum'],
    [min + step, 'Accept', 'Just above the minimum'],
    [mid, 'Accept', 'A normal value inside the range'],
    [max - step, 'Accept', 'Just below the maximum'],
    [max, 'Accept', 'The maximum'],
    [max + step, 'Reject', 'Just above the maximum'],
  ]
  const seen = new Set<number>()
  const rows: BoundaryRow[] = []
  for (const [n, expected, why] of candidates) {
    if (expected === 'Accept' && (n < min || n > max)) continue
    if (seen.has(n)) continue
    seen.add(n)
    rows.push({ value: show(n), expected, why })
  }
  return { ok: true, value: rows }
}

// ---- Dates ------------------------------------------------------------------------------

const DAY = 86_400_000
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** Strict YYYY-MM-DD as a UTC day number, or null (rejects 2026-02-30). */
export function parseDay(text: string): number | null {
  const m = text.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const t = Date.UTC(y, mo - 1, d)
  const back = new Date(t)
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null
  return t / DAY
}

export function showDay(day: number): string {
  return new Date(day * DAY).toISOString().slice(0, 10)
}

export function weekday(day: number): string {
  return WEEKDAYS[new Date(day * DAY).getUTCDay()]
}

/** Calendar days from a to b (negative if b is earlier). */
export function daysBetween(a: number, b: number): number {
  return b - a
}

/** Add whole months; a day that does not exist in the target month is moved to its last day. */
export function addMonths(day: number, months: number): { day: number; clamped: boolean } {
  const d = new Date(day * DAY)
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth() + months
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  const date = Math.min(d.getUTCDate(), last)
  return { day: Date.UTC(y, m, date) / DAY, clamped: date !== d.getUTCDate() }
}

/** Full years of age on a date. A 29 February birthday counts as reached on 1 March in other years. */
export function ageOn(birth: number, on: number): number | null {
  if (on < birth) return null
  const b = new Date(birth * DAY)
  const o = new Date(on * DAY)
  let age = o.getUTCFullYear() - b.getUTCFullYear()
  const before =
    o.getUTCMonth() < b.getUTCMonth() || (o.getUTCMonth() === b.getUTCMonth() && o.getUTCDate() < b.getUTCDate())
  if (before) age -= 1
  return age
}

export interface DateCase {
  date: string
  weekday: string
  expected: 'Inside' | 'Outside'
  why: string
}

/** Test dates for a period that includes both its start and end date. */
export function periodBoundaries(startText: string, endText: string): Result<DateCase[]> {
  const s = parseDay(startText)
  const e = parseDay(endText)
  if (s === null || e === null) return { ok: false, error: 'Enter real dates as YYYY-MM-DD.' }
  if (e < s) return { ok: false, error: 'The end date is before the start date.' }
  const rows: [number, DateCase['expected'], string][] = [
    [s - 1, 'Outside', 'Day before the start'],
    [s, 'Inside', 'Start date'],
    [e, 'Inside', 'End date'],
    [e + 1, 'Outside', 'Day after the end'],
  ]
  const seen = new Set<number>()
  return {
    ok: true,
    value: rows
      .filter(([d]) => (seen.has(d) ? false : (seen.add(d), true)))
      .map(([d, expected, why]) => ({ date: showDay(d), weekday: weekday(d), expected, why })),
  }
}

// ---- Pairwise ---------------------------------------------------------------------------

export interface Parameter {
  name: string
  values: string[]
}

/** Parse "Name: a, b, c" lines into parameters. */
export function parseParameters(text: string): Result<Parameter[]> {
  const params: Parameter[] = []
  for (const [i, raw] of text.split('\n').entries()) {
    const line = raw.trim()
    if (!line) continue
    const at = line.indexOf(':')
    if (at < 1) return { ok: false, error: `Line ${i + 1}: write it as "Name: value 1, value 2".` }
    const name = line.slice(0, at).trim()
    const values = [...new Set(line.slice(at + 1).split(',').map((v) => v.trim()).filter(Boolean))]
    if (!values.length) return { ok: false, error: `Line ${i + 1}: "${name}" has no values.` }
    params.push({ name, values })
  }
  if (params.length < 2) return { ok: false, error: 'Add at least two parameters, one per line.' }
  if (params.length > 15) return { ok: false, error: 'Use at most 15 parameters.' }
  if (params.some((p) => p.values.length > 20)) return { ok: false, error: 'Use at most 20 values per parameter.' }
  return { ok: true, value: params }
}

export function fullCombinationCount(params: Parameter[]): number {
  return params.reduce((n, p) => n * p.values.length, 1)
}

/**
 * Greedy all-pairs: every value of every parameter meets every value of every other parameter
 * in at least one row. Deterministic, so the same input always gives the same table.
 */
export function pairwise(params: Parameter[]): number[][] {
  const key = (i: number, a: number, j: number, b: number) => `${i}:${a}|${j}:${b}`
  const uncovered = new Set<string>()
  for (let i = 0; i < params.length; i++)
    for (let j = i + 1; j < params.length; j++)
      for (let a = 0; a < params[i].values.length; a++)
        for (let b = 0; b < params[j].values.length; b++) uncovered.add(key(i, a, j, b))

  const rows: number[][] = []
  while (uncovered.size) {
    // Seed the row with the first pair still missing, then fill each other parameter with the
    // value that covers the most missing pairs together with what is already chosen.
    const [first] = uncovered
    const [[i, a], [j, b]] = first.split('|').map((p) => p.split(':').map(Number))
    const row: number[] = params.map(() => -1)
    row[i] = a
    row[j] = b
    for (let p = 0; p < params.length; p++) {
      if (row[p] !== -1) continue
      let best = 0
      let bestGain = -1
      for (let v = 0; v < params[p].values.length; v++) {
        let gain = 0
        for (let q = 0; q < params.length; q++) {
          if (q === p || row[q] === -1) continue
          if (uncovered.has(q < p ? key(q, row[q], p, v) : key(p, v, q, row[q]))) gain++
        }
        if (gain > bestGain) [best, bestGain] = [v, gain]
      }
      row[p] = best
    }
    for (let x = 0; x < params.length; x++)
      for (let y = x + 1; y < params.length; y++) uncovered.delete(key(x, row[x], y, row[y]))
    rows.push(row)
  }
  return rows
}

// ---- Text length and edge-case inputs ---------------------------------------------------

export interface TextStats {
  characters: number
  utf16Units: number
  utf8Bytes: number
  lines: number
  words: number
  leadingOrTrailingSpace: boolean
  nonAscii: number
  invisible: string[]
}

const INVISIBLE: Record<string, string> = {
  '\u00a0': 'no-break space',
  '\u200b': 'zero-width space',
  '\u200c': 'zero-width non-joiner',
  '\u200d': 'zero-width joiner',
  '\u2060': 'word joiner',
  '\ufeff': 'byte order mark',
  '\t': 'tab',
  '\r': 'carriage return',
}

export function textStats(text: string): TextStats {
  const chars = [...text]
  const found = new Set<string>()
  for (const c of chars) if (INVISIBLE[c]) found.add(INVISIBLE[c])
  return {
    characters: chars.length,
    utf16Units: text.length,
    utf8Bytes: new TextEncoder().encode(text).length,
    lines: text === '' ? 0 : text.split('\n').length,
    words: text.trim() ? text.trim().split(/\s+/).length : 0,
    leadingOrTrailingSpace: text !== text.trim(),
    nonAscii: chars.filter((c) => c.codePointAt(0)! > 127).length,
    invisible: [...found],
  }
}

export interface EdgeInput {
  group: string
  label: string
  value: string
}

/** Inputs that commonly expose validation and display problems. `max` is the field's limit. */
export function edgeInputs(max: number): EdgeInput[] {
  const n = Math.max(1, Math.min(Math.floor(max) || 1, 10_000))
  const filler = (len: number) => 'a'.repeat(Math.max(0, len - 1)) + (len > 0 ? 'Z' : '')
  return [
    { group: 'Length', label: `${n - 1} characters (one under the limit)`, value: filler(n - 1) },
    { group: 'Length', label: `${n} characters (the limit)`, value: filler(n) },
    { group: 'Length', label: `${n + 1} characters (one over the limit)`, value: filler(n + 1) },
    { group: 'Empty and spaces', label: 'Empty', value: '' },
    { group: 'Empty and spaces', label: 'One space', value: ' ' },
    { group: 'Empty and spaces', label: 'Leading and trailing spaces', value: '  Juan Dela Cruz  ' },
    { group: 'Empty and spaces', label: 'Two spaces inside', value: 'Juan  Dela Cruz' },
    { group: 'Empty and spaces', label: 'Tab and new line', value: 'Juan\tDela\nCruz' },
    { group: 'Names', label: 'Ñ and accents', value: 'José Peñaranda Ibañez' },
    { group: 'Names', label: 'Apostrophe', value: "Ma. Teresa O'Neil" },
    { group: 'Names', label: 'Hyphen and suffix', value: 'Dela Cruz-Santos Jr.' },
    { group: 'Names', label: 'Single letter', value: 'Q' },
    { group: 'Unicode', label: 'Emoji (2 UTF-16 units, 4 bytes)', value: 'Test 😀' },
    { group: 'Unicode', label: 'Combining accent (looks like é)', value: 'e\u0301' },
    { group: 'Unicode', label: 'Right-to-left text', value: 'مرحبا' },
    { group: 'Unicode', label: 'Chinese characters', value: '测试数据' },
    { group: 'Unicode', label: 'Zero-width space hidden inside', value: 'ABC\u200b123' },
    { group: 'Numbers as text', label: 'Leading zeros', value: '007' },
    { group: 'Numbers as text', label: 'Negative zero', value: '-0' },
    { group: 'Numbers as text', label: 'Exponent', value: '1e3' },
    { group: 'Numbers as text', label: 'Comma as decimal mark', value: '1,50' },
    { group: 'Numbers as text', label: 'Thousands separator', value: '1,000.00' },
    { group: 'Input handling', label: 'Single quote (SQL)', value: "' OR '1'='1" },
    { group: 'Input handling', label: 'HTML tag', value: '<b>bold</b>' },
    { group: 'Input handling', label: 'Script tag (should show as text)', value: '<script>alert(1)</script>' },
    { group: 'Input handling', label: 'Formula (spreadsheet export)', value: '=SUM(1,2)' },
    { group: 'Input handling', label: 'Path characters', value: '../../etc' },
  ]
}

// ---- Timestamps -------------------------------------------------------------------------

export interface TimestampView {
  utc: string
  manila: string
  local: string
  epochSeconds: number
  epochMillis: number
  read: string
}

/** Read epoch seconds (10 digits), epoch milliseconds (13 digits) or an ISO date/time. */
export function convertTimestamp(input: string, localZone?: string): Result<TimestampView> {
  const text = input.trim()
  let ms: number
  let read: string
  if (/^-?\d{1,11}$/.test(text)) {
    ms = Number(text) * 1000
    read = 'Read as Unix time in seconds.'
  } else if (/^-?\d{12,14}$/.test(text)) {
    ms = Number(text)
    read = 'Read as Unix time in milliseconds.'
  } else if (/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?)?$/.test(text)) {
    const iso = text.replace(' ', 'T')
    const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(iso)
    const dateOnly = iso.length === 10
    ms = Date.parse(dateOnly ? `${iso}T00:00:00Z` : hasZone ? iso : `${iso}Z`)
    read = dateOnly
      ? 'A date without a time: read as midnight UTC.'
      : hasZone
        ? 'Read as an ISO date and time with its time zone.'
        : 'No time zone given: read as UTC. Check which zone the system really uses.'
  } else {
    return { ok: false, error: 'Enter Unix seconds (e.g. 1766102400), milliseconds, or an ISO date like 2026-12-19T08:00:00+08:00.' }
  }
  if (!Number.isFinite(ms) || Math.abs(ms) > 8.64e15) return { ok: false, error: 'That date is out of range.' }
  const fmt = (zone?: string) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      dateStyle: 'full',
      timeStyle: 'long',
    }).format(new Date(ms))
  return {
    ok: true,
    value: {
      utc: new Date(ms).toISOString(),
      manila: fmt('Asia/Manila'),
      local: fmt(localZone),
      epochSeconds: Math.floor(ms / 1000),
      epochMillis: ms,
      read,
    },
  }
}

// ---- cURL to ticket ---------------------------------------------------------------------

export interface ParsedCurl {
  method: string
  url: string
  query: [string, string][]
  headers: [string, string][]
  body: string | null
  notes: string[]
}

const HIDDEN = '•••• (hidden)'
const SECRET_NAME = /auth|token|secret|password|passwd|pwd|cookie|session|api[-_]?key|signature|credential/i

export function isSecretName(name: string): boolean {
  return SECRET_NAME.test(name)
}

/** Split a shell command into words: quotes, $'…', backslash escapes and line continuations. */
export function shellWords(cmd: string): Result<string[]> {
  const words: string[] = []
  let cur = ''
  let has = false
  let i = 0
  const s = cmd.replace(/\\\r?\n/g, ' ').replace(/\^\r?\n/g, ' ') // bash and Windows cmd line breaks
  while (i < s.length) {
    const c = s[i]
    if (/\s/.test(c)) {
      if (has) words.push(cur)
      cur = ''
      has = false
      i++
    } else if (c === "'") {
      const end = s.indexOf("'", i + 1)
      if (end < 0) return { ok: false, error: 'A single quote is not closed.' }
      cur += s.slice(i + 1, end)
      has = true
      i = end + 1
    } else if (c === '$' && s[i + 1] === "'") {
      i += 2
      while (i < s.length && s[i] !== "'") {
        if (s[i] === '\\' && i + 1 < s.length) {
          const e = s[i + 1]
          cur += e === 'n' ? '\n' : e === 't' ? '\t' : e === 'r' ? '\r' : e
          i += 2
        } else cur += s[i++]
      }
      if (i >= s.length) return { ok: false, error: "A $'…' quote is not closed." }
      has = true
      i++
    } else if (c === '"') {
      i++
      while (i < s.length && s[i] !== '"') {
        if (s[i] === '\\' && i + 1 < s.length && '"\\$`'.includes(s[i + 1])) {
          cur += s[i + 1]
          i += 2
        } else cur += s[i++]
      }
      if (i >= s.length) return { ok: false, error: 'A double quote is not closed.' }
      has = true
      i++
    } else if (c === '\\' && i + 1 < s.length) {
      cur += s[i + 1]
      has = true
      i += 2
    } else {
      cur += c
      has = true
      i++
    }
  }
  if (has) words.push(cur)
  return { ok: true, value: words }
}

/** Parse a "Copy as cURL" command from browser developer tools or Postman. */
export function parseCurl(cmd: string): Result<ParsedCurl> {
  const w = shellWords(cmd.trim())
  if (!w.ok) return w
  const words = w.value
  if (!words.length || !/^curl(\.exe)?$/i.test(words[0]))
    return { ok: false, error: 'Paste a command that starts with curl (in DevTools: right-click the request, Copy as cURL).' }
  let method = ''
  let url = ''
  const headers: [string, string][] = []
  const data: string[] = []
  const notes: string[] = []
  let getWithData = false
  const takesValue = new Set(['-X', '--request', '-H', '--header', '-d', '--data', '--data-raw', '--data-binary',
    '--data-ascii', '--data-urlencode', '--json', '-u', '--user', '-b', '--cookie', '--url', '-A', '--user-agent',
    '-e', '--referer', '-o', '--output', '-m', '--max-time', '--connect-timeout', '-x', '--proxy', '-F', '--form'])
  for (let i = 1; i < words.length; i++) {
    let flag = words[i]
    let value: string | undefined
    const eq = flag.startsWith('--') ? flag.indexOf('=') : -1
    if (eq > 0) {
      value = flag.slice(eq + 1)
      flag = flag.slice(0, eq)
    } else if (/^-[XHdubAeoFmx].+/.test(flag)) {
      value = flag.slice(2)
      flag = flag.slice(0, 2)
    } else if (takesValue.has(flag)) {
      value = words[++i]
      if (value === undefined) return { ok: false, error: `${flag} needs a value.` }
    }
    switch (flag) {
      case '-X':
      case '--request':
        method = value!.toUpperCase()
        break
      case '-H':
      case '--header': {
        const at = value!.indexOf(':')
        if (at > 0) headers.push([value!.slice(0, at).trim(), value!.slice(at + 1).trim()])
        break
      }
      case '-d':
      case '--data':
      case '--data-raw':
      case '--data-binary':
      case '--data-ascii':
      case '--data-urlencode':
        if (value!.startsWith('@') && flag !== '--data-raw') notes.push(`The body is read from a file (${value}); it is not shown here.`)
        else data.push(value!)
        break
      case '--json':
        data.push(value!)
        headers.push(['Content-Type', 'application/json'])
        break
      case '-u':
      case '--user':
        headers.push(['Authorization', 'Basic (user and password given with -u)'])
        break
      case '-b':
      case '--cookie':
        headers.push(['Cookie', value!])
        break
      case '-A':
      case '--user-agent':
        headers.push(['User-Agent', value!])
        break
      case '-e':
      case '--referer':
        headers.push(['Referer', value!])
        break
      case '-F':
      case '--form':
        data.push(value!)
        notes.push('The request sends a form (-F); file parts are not included here.')
        break
      case '--url':
        url = value!
        break
      case '-G':
      case '--get':
        getWithData = true
        break
      default:
        if (!flag.startsWith('-') && !url) url = flag
    }
  }
  if (!url) return { ok: false, error: 'No URL found in the command.' }
  let parsed: URL
  try {
    parsed = new URL(/^[a-z]+:\/\//i.test(url) ? url : `http://${url}`)
  } catch {
    return { ok: false, error: `The URL is not valid: ${url}` }
  }
  if (parsed.username || parsed.password) {
    headers.push(['Authorization', 'Basic (user and password were in the URL)'])
    notes.push('The URL contained a user name and password; they were removed.')
    parsed.username = ''
    parsed.password = ''
  }
  let body: string | null = data.length ? data.join('&') : null
  if (getWithData && body) {
    for (const part of body.split('&')) {
      const [k, ...v] = part.split('=')
      parsed.searchParams.append(k, v.join('='))
    }
    body = null
  }
  if (!method) method = body !== null ? 'POST' : 'GET'
  const query = [...parsed.searchParams.entries()]
  parsed.search = ''
  return { ok: true, value: { method, url: parsed.toString(), query, headers, body, notes } }
}

function maskJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(maskJson)
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, isSecretName(k) && typeof v !== 'object' ? HIDDEN : maskJson(v)]),
    )
  return value
}

/** A request body with secret JSON keys and form fields hidden. `pretty` indents JSON. */
export function maskBody(body: string, hideSecrets: boolean, pretty: boolean): string {
  const hide = (name: string, value: string) => (hideSecrets && isSecretName(name) ? HIDDEN : value)
  try {
    const json = JSON.parse(body)
    return pretty || hideSecrets ? JSON.stringify(hideSecrets ? maskJson(json) : json, null, pretty ? 2 : undefined) : body
  } catch {
    if (!/^[^=&\s]+=[^&]*(&[^=&\s]+=[^&]*)*$/.test(body)) return body
    return body
      .split('&')
      .map((p) => {
        const [k, ...v] = p.split('=')
        let name = k
        try {
          name = decodeURIComponent(k)
        } catch {
          // keep the raw name
        }
        return `${k}=${hide(name, v.join('='))}`
      })
      .join('&')
  }
}

/** Request text for a ticket, with secrets in headers, query, form fields and JSON bodies hidden. */
export function curlForTicket(req: ParsedCurl, hideSecrets = true): string {
  const hide = (name: string, value: string) => (hideSecrets && isSecretName(name) ? HIDDEN : value)
  const lines = [`${req.method} ${req.url}`]
  if (req.query.length) {
    lines.push('', 'Query parameters:')
    for (const [k, v] of req.query) lines.push(`  ${k} = ${hide(k, v)}`)
  }
  if (req.headers.length) {
    lines.push('', 'Headers:')
    for (const [k, v] of req.headers) lines.push(`  ${k}: ${hide(k, v)}`)
  }
  if (req.body !== null) lines.push('', 'Body:', maskBody(req.body, hideSecrets, true))
  if (req.notes.length) lines.push('', ...req.notes.map((n) => `Note: ${n}`))
  return lines.join('\n')
}
