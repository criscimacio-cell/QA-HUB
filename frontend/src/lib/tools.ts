// Toolbox utilities (Phase 5, AC23). Pure functions, all run in the browser: nothing typed
// into the toolbox is sent anywhere (the SQL playground is the one server-side tool, and it
// runs on this computer against a throwaway in-memory database).

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

// ---- JSON ------------------------------------------------------------------------------

function jsonErrorWithPosition(text: string, err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  const m = /position (\d+)/.exec(msg)
  if (!m || /line \d+/.test(msg)) return msg // some browsers already say the line and column
  const pos = Number(m[1])
  const before = text.slice(0, pos)
  const line = before.split('\n').length
  const col = pos - before.lastIndexOf('\n')
  return `${msg} (line ${line}, column ${col})`
}

export function formatJson(text: string, indent: number | 'minify' = 2): Result<string> {
  if (!text.trim()) return { ok: false, error: 'Paste some JSON first.' }
  try {
    const value: unknown = JSON.parse(text)
    return { ok: true, value: indent === 'minify' ? JSON.stringify(value) : JSON.stringify(value, null, indent) }
  } catch (err) {
    return { ok: false, error: jsonErrorWithPosition(text, err) }
  }
}

export interface JsonDifference {
  path: string
  kind: 'added' | 'removed' | 'changed' | 'type'
  left?: unknown
  right?: unknown
}

function typeOf(v: unknown): string {
  return v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v
}

/** Structural differences between two JSON values. Key order does not count; array order does. */
export function compareJson(left: unknown, right: unknown, path = '$', out: JsonDifference[] = []): JsonDifference[] {
  if (out.length >= 500) return out
  const lt = typeOf(left)
  const rt = typeOf(right)
  if (lt !== rt) {
    out.push({ path, kind: 'type', left, right })
  } else if (lt === 'array') {
    const a = left as unknown[]
    const b = right as unknown[]
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const p = `${path}[${i}]`
      if (i >= a.length) out.push({ path: p, kind: 'added', right: b[i] })
      else if (i >= b.length) out.push({ path: p, kind: 'removed', left: a[i] })
      else compareJson(a[i], b[i], p, out)
    }
  } else if (lt === 'object') {
    const a = left as Record<string, unknown>
    const b = right as Record<string, unknown>
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()
    for (const k of keys) {
      const p = /^[A-Za-z_$][\w$]*$/.test(k) ? `${path}.${k}` : `${path}[${JSON.stringify(k)}]`
      if (!(k in a)) out.push({ path: p, kind: 'added', right: b[k] })
      else if (!(k in b)) out.push({ path: p, kind: 'removed', left: a[k] })
      else compareJson(a[k], b[k], p, out)
    }
  } else if (left !== right) {
    out.push({ path, kind: 'changed', left, right })
  }
  return out
}

// ---- XML -------------------------------------------------------------------------------

export function formatXml(text: string): Result<string> {
  if (!text.trim()) return { ok: false, error: 'Paste some XML first.' }
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  const err = doc.getElementsByTagName('parsererror')[0]
  if (err) {
    // Chrome wraps the message in "This page contains the following errors: … Below is a rendering …";
    // the real message is in the inner <div>. Firefox gives "XML Parsing Error: …" on the first line.
    const inner = err.querySelector('div')?.textContent || err.textContent || 'Invalid XML'
    const message = inner
      .replace(/^This page contains the following errors:/, '')
      .replace(/Below is a rendering of the page up to the first error\.?$/, '')
      .trim()
      .split('\n')[0]
    return { ok: false, error: `Not valid XML: ${message}` }
  }
  const lines: string[] = []
  const walk = (node: Node, depth: number) => {
    const pad = '  '.repeat(depth)
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element
      const attrs = Array.from(el.attributes)
        .map((a) => ` ${a.name}="${escapeXml(a.value)}"`)
        .join('')
      const children = Array.from(el.childNodes).filter(
        (c) => !(c.nodeType === Node.TEXT_NODE && !(c.textContent ?? '').trim()),
      )
      if (children.length === 0) lines.push(`${pad}<${el.tagName}${attrs}/>`)
      else if (children.length === 1 && children[0].nodeType === Node.TEXT_NODE)
        lines.push(`${pad}<${el.tagName}${attrs}>${escapeXml((children[0].textContent ?? '').trim())}</${el.tagName}>`)
      else {
        lines.push(`${pad}<${el.tagName}${attrs}>`)
        children.forEach((c) => walk(c, depth + 1))
        lines.push(`${pad}</${el.tagName}>`)
      }
    } else if (node.nodeType === Node.TEXT_NODE) {
      lines.push(pad + escapeXml((node.textContent ?? '').trim()))
    } else if (node.nodeType === Node.COMMENT_NODE) {
      lines.push(`${pad}<!--${node.textContent}-->`)
    } else if (node.nodeType === Node.CDATA_SECTION_NODE) {
      lines.push(`${pad}<![CDATA[${node.textContent}]]>`)
    }
  }
  walk(doc.documentElement, 0)
  return { ok: true, value: lines.join('\n') }
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

// ---- Base64 / URL ----------------------------------------------------------------------

export function base64Encode(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  bytes.forEach((b) => (bin += String.fromCharCode(b)))
  return btoa(bin)
}

export function base64Decode(text: string): Result<string> {
  const clean = text.trim().replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '')
  const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4)
  try {
    const bin = atob(padded)
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
    return { ok: true, value: new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
  } catch {
    return { ok: false, error: 'Not valid Base64, or the decoded bytes are not UTF-8 text.' }
  }
}

export function urlDecode(text: string): Result<string> {
  try {
    return { ok: true, value: decodeURIComponent(text.replace(/\+/g, ' ')) }
  } catch {
    return { ok: false, error: 'Not valid URL encoding (a % is not followed by two hex digits).' }
  }
}

// ---- JWT -------------------------------------------------------------------------------

export interface DecodedJwt {
  header: unknown
  payload: unknown
  hasSignature: boolean
  /** Human-readable time claims (exp, iat, nbf) in UTC. */
  times: { claim: string; value: string; past: boolean }[]
}

/** Decodes a JWT. It does NOT verify the signature: never trust the content because it decodes. */
export function decodeJwt(token: string, now = Date.now()): Result<DecodedJwt> {
  const parts = token.trim().split('.')
  if (parts.length !== 3) return { ok: false, error: 'A JWT has three parts separated by dots.' }
  const parse = (p: string, what: string): Result<unknown> => {
    const d = base64Decode(p)
    if (!d.ok) return { ok: false, error: `The ${what} is not valid Base64URL.` }
    try {
      return { ok: true, value: JSON.parse(d.value) }
    } catch {
      return { ok: false, error: `The ${what} is not JSON.` }
    }
  }
  const header = parse(parts[0], 'header')
  if (!header.ok) return header
  const payload = parse(parts[1], 'payload')
  if (!payload.ok) return payload
  const times: DecodedJwt['times'] = []
  const p = payload.value as Record<string, unknown>
  for (const claim of ['exp', 'iat', 'nbf']) {
    const v = p && typeof p === 'object' ? p[claim] : undefined
    if (typeof v === 'number') {
      times.push({ claim, value: new Date(v * 1000).toISOString().replace('.000Z', 'Z'), past: v * 1000 < now })
    }
  }
  return { ok: true, value: { header: header.value, payload: payload.value, hasSignature: parts[2].length > 0, times } }
}

// ---- Regex -----------------------------------------------------------------------------

export interface RegexMatch {
  index: number
  text: string
  groups: (string | undefined)[]
}

export function testRegex(pattern: string, flags: string, text: string, limit = 1000): Result<RegexMatch[]> {
  let re: RegExp
  try {
    re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g')
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid pattern.' }
  }
  const out: RegexMatch[] = []
  for (const m of text.matchAll(re)) {
    out.push({ index: m.index ?? 0, text: m[0], groups: m.slice(1) })
    if (out.length >= limit) break
  }
  return { ok: true, value: out }
}

// ---- Text diff -------------------------------------------------------------------------

export interface DiffLine {
  kind: 'same' | 'added' | 'removed'
  text: string
}

export const MAX_DIFF_LINES = 3000

/** Line diff using the longest common subsequence. */
export function diffLines(a: string, b: string): Result<DiffLine[]> {
  const x = a.split('\n')
  const y = b.split('\n')
  if (x.length > MAX_DIFF_LINES || y.length > MAX_DIFF_LINES)
    return { ok: false, error: `Each text can have at most ${MAX_DIFF_LINES} lines.` }
  const n = x.length
  const m = y.length
  const lcs: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      lcs[i][j] = x[i] === y[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
  const out: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (x[i] === y[j]) {
      out.push({ kind: 'same', text: x[i] })
      i++
      j++
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) out.push({ kind: 'removed', text: x[i++] })
    else out.push({ kind: 'added', text: y[j++] })
  }
  while (i < n) out.push({ kind: 'removed', text: x[i++] })
  while (j < m) out.push({ kind: 'added', text: y[j++] })
  return { ok: true, value: out }
}

// ---- CSV -------------------------------------------------------------------------------

/** CSV with quoting, and a leading ' on cells that a spreadsheet would run as a formula. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows
    .map((r) =>
      r
        .map((cell) => {
          let s = cell === null || cell === undefined ? '' : String(cell)
          if (typeof cell === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
          return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
        })
        .join(','),
    )
    .join('\r\n')
}

/** True if a quoted cell is never closed: the rest of the text is then read as one cell. */
export function csvHasUnclosedQuote(text: string): boolean {
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '"') continue
    if (quoted && text[i + 1] === '"') i++
    else quoted = !quoted
  }
  return quoted
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

// ---- Synthetic patients ----------------------------------------------------------------

/** Small deterministic PRNG so the same seed gives the same data (repeatable tests). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const CALLSIGNS = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India', 'Juliet', 'Kilo', 'Lima']
const PLANS = ['GOLD', 'SILVER', 'BRONZE', '']

export interface SyntheticPatient {
  patient_id: string
  name: string
  birth_date: string
  sex: 'F' | 'M' | 'U'
  plan: string
  plan_end: string
}

/**
 * Obviously fake patients for test data. Names are "Test Patient <callsign> <n>" and IDs start
 * with TEST- so the data can never be mistaken for, or match, a real person.
 */
export function syntheticPatients(count: number, seed = 1, edgeCases = true): SyntheticPatient[] {
  const rnd = mulberry32(seed)
  const n = Math.max(1, Math.min(count, 1000))
  const out: SyntheticPatient[] = []
  const pad = (v: number) => String(v).padStart(2, '0')
  for (let i = 0; i < n; i++) {
    const year = 1930 + Math.floor(rnd() * 95)
    const month = 1 + Math.floor(rnd() * 12)
    const day = 1 + Math.floor(rnd() * 28)
    out.push({
      patient_id: `TEST-${String(100000 + i).slice(1)}`,
      name: `Test Patient ${CALLSIGNS[Math.floor(rnd() * CALLSIGNS.length)]} ${i + 1}`,
      birth_date: `${year}-${pad(month)}-${pad(day)}`,
      sex: (['F', 'M', 'U'] as const)[Math.floor(rnd() * 3)],
      plan: PLANS[Math.floor(rnd() * PLANS.length)],
      plan_end: `${2025 + Math.floor(rnd() * 3)}-${pad(1 + Math.floor(rnd() * 12))}-28`,
    })
    if (!out[i].plan) out[i].plan_end = '' // no plan, so no plan end date
  }
  if (edgeCases && n >= 4) {
    // Boundary values worth testing, placed at the start so they are seen.
    out[0] = { ...out[0], birth_date: '2000-02-29', name: 'Test Patient Leapday 1' }
    out[1] = { ...out[1], name: "Test Patient O'Brien-Ünal 2" }
    out[2] = { ...out[2], plan: '', plan_end: '' }
    // Today in this computer's time zone (toISOString would give the UTC date: yesterday in Manila before 8 a.m.).
    const now = new Date()
    out[3] = {
      ...out[3],
      birth_date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
      name: 'Test Patient Newborn 4',
      plan: out[3].plan || 'GOLD',
      plan_end: `${now.getFullYear() + 1}-${pad(now.getMonth() + 1)}-28`, // after the birth date
    }
  }
  return out
}

// ---- Hash ------------------------------------------------------------------------------

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

// ---- HTTP status reference -------------------------------------------------------------

export const HTTP_STATUSES: { code: number; name: string; meaning: string }[] = [
  { code: 200, name: 'OK', meaning: 'The request worked and the response has the result.' },
  { code: 201, name: 'Created', meaning: 'Something new was created (check the Location header or body for it).' },
  { code: 204, name: 'No Content', meaning: 'It worked and there is nothing to send back (common after delete).' },
  { code: 301, name: 'Moved Permanently', meaning: 'The resource lives at a new URL for good.' },
  { code: 302, name: 'Found', meaning: 'Temporary redirect to another URL.' },
  { code: 304, name: 'Not Modified', meaning: 'Your cached copy is still current.' },
  { code: 400, name: 'Bad Request', meaning: 'The request is malformed: wrong JSON, missing or invalid fields.' },
  { code: 401, name: 'Unauthorized', meaning: 'Not logged in, or the token is missing, expired or invalid.' },
  { code: 403, name: 'Forbidden', meaning: 'Logged in, but not allowed to do this.' },
  { code: 404, name: 'Not Found', meaning: 'Nothing at this URL, or the record does not exist (or is hidden from you).' },
  { code: 405, name: 'Method Not Allowed', meaning: 'The URL exists but not for this method (e.g. DELETE).' },
  { code: 409, name: 'Conflict', meaning: 'Clashes with the current state, e.g. a duplicate or an edit conflict.' },
  { code: 413, name: 'Content Too Large', meaning: 'The upload or body is bigger than the server accepts.' },
  { code: 415, name: 'Unsupported Media Type', meaning: 'Wrong Content-Type or file type.' },
  { code: 422, name: 'Unprocessable Content', meaning: 'Well-formed, but the values break a rule (validation error).' },
  { code: 429, name: 'Too Many Requests', meaning: 'Rate limit hit; wait and retry (see Retry-After).' },
  { code: 500, name: 'Internal Server Error', meaning: 'The server failed. Always worth a defect: capture time and request.' },
  { code: 502, name: 'Bad Gateway', meaning: 'A proxy got a bad answer from the server behind it.' },
  { code: 503, name: 'Service Unavailable', meaning: 'The server or a dependency is down or overloaded.' },
  { code: 504, name: 'Gateway Timeout', meaning: 'A proxy waited too long for the server behind it.' },
]
