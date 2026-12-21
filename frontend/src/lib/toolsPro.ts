// Toolbox upgrades (0.9.0): the features testers use most in the well-known online tools,
// rebuilt to run in this browser only. Nothing here sends data anywhere.

import { base64Decode, type Result } from './tools'
import { maskBody } from './qaTools'

// ---- Files and downloads -----------------------------------------------------------------

export function downloadBlob(name: string, data: BlobPart, type = 'application/octet-stream'): void {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ---- JSON --------------------------------------------------------------------------------

export interface JsonErrorInfo {
  message: string
  line: number | null
  column: number | null
  /** The bad line with a caret under the column, for showing in a <pre>. */
  context: string
}

/**
 * Offset of the first syntax error in strict JSON, or null if none is found.
 * Browsers word JSON errors differently and some give no position, so the tool finds it itself.
 */
export function jsonErrorOffset(text: string): number | null {
  let i = 0
  const ws = () => {
    while (i < text.length && ' \t\n\r'.includes(text[i])) i++
  }
  const fail = (): never => {
    throw i
  }
  const lit = (word: string) => {
    for (const ch of word) if (text[i++] !== ch) (i--, fail())
  }
  const str = () => {
    i++ // opening quote
    for (;;) {
      if (i >= text.length) fail()
      const c = text[i]
      if (c === '"') return void i++
      if (c < ' ') fail()
      if (c === '\\') {
        i++
        const e = text[i]
        if (e === 'u') {
          for (let k = 1; k <= 4; k++) if (!/[0-9a-fA-F]/.test(text[i + k] ?? '')) ((i += k), fail())
          i += 5
        } else if (e !== undefined && '"\\/bfnrt'.includes(e)) i++
        else fail()
      } else i++
    }
  }
  const num = () => {
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i))
    if (!m || !m[0] || m[0] === '-') fail()
    i += m![0].length
  }
  const value = (): void => {
    ws()
    const c = text[i]
    if (c === '{') {
      i++
      ws()
      if (text[i] === '}') return void i++
      for (;;) {
        ws()
        if (text[i] !== '"') fail()
        str()
        ws()
        if (text[i] !== ':') fail()
        i++
        value()
        ws()
        if (text[i] === ',') i++
        else if (text[i] === '}') return void i++
        else fail()
      }
    }
    if (c === '[') {
      i++
      ws()
      if (text[i] === ']') return void i++
      for (;;) {
        value()
        ws()
        if (text[i] === ',') i++
        else if (text[i] === ']') return void i++
        else fail()
      }
    }
    if (c === '"') return str()
    if (c === 't') return lit('true')
    if (c === 'f') return lit('false')
    if (c === 'n') return lit('null')
    if (c === '-' || (c >= '0' && c <= '9')) return num()
    fail()
  }
  try {
    value()
    ws()
    return i < text.length ? i : null
  } catch (e) {
    return typeof e === 'number' ? Math.min(e, text.length) : null
  }
}

export function jsonError(text: string, err: unknown): JsonErrorInfo {
  const message = err instanceof Error ? err.message : String(err)
  let line: number | null = null
  let column: number | null = null
  const lc = /line (\d+) column (\d+)/.exec(message)
  const pos = /position (\d+)/.exec(message)
  if (lc) {
    line = Number(lc[1])
    column = Number(lc[2])
  }
  const at = lc ? null : pos ? Number(pos[1]) : jsonErrorOffset(text)
  if (!lc && at !== null) {
    const before = text.slice(0, at)
    line = before.split('\n').length
    column = at - before.lastIndexOf('\n')
  }
  let context = ''
  if (line !== null && column !== null) {
    const lines = text.split('\n')
    const from = Math.max(0, line - 2)
    const shown = lines.slice(from, line)
    const width = String(line).length
    context = shown.map((l, i) => `${String(from + i + 1).padStart(width)} | ${l}`).join('\n')
    context += `\n${' '.repeat(width)} | ${' '.repeat(Math.max(0, column - 1))}^`
  }
  const where = line !== null && !/line \d+/.test(message) ? ` (line ${line}, column ${column})` : ''
  return { message: message + where, line, column, context }
}

export function sortKeysDeep(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeysDeep)
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.keys(v as object)
        .sort()
        .map((k) => [k, sortKeysDeep((v as Record<string, unknown>)[k])]),
    )
  return v
}

export type Indent = '2' | '4' | 'tab' | 'minify'

export function stringifyJson(value: unknown, indent: Indent, sortKeys = false): string {
  const v = sortKeys ? sortKeysDeep(value) : value
  if (indent === 'minify') return JSON.stringify(v)
  return JSON.stringify(v, null, indent === 'tab' ? '\t' : Number(indent))
}

export interface JsonStats {
  objects: number
  arrays: number
  keys: number
  values: number
  depth: number
}

export function jsonStats(value: unknown): JsonStats {
  const s: JsonStats = { objects: 0, arrays: 0, keys: 0, values: 0, depth: 0 }
  const walk = (v: unknown, d: number) => {
    s.depth = Math.max(s.depth, d)
    if (Array.isArray(v)) {
      s.arrays++
      v.forEach((x) => walk(x, d + 1))
    } else if (v && typeof v === 'object') {
      s.objects++
      for (const [, x] of Object.entries(v)) {
        s.keys++
        walk(x, d + 1)
      }
    } else s.values++
  }
  walk(value, 0)
  return s
}

/** A path for a key, in the same style the query box accepts: $.a.b[0]["odd key"]. */
export function childPath(parent: string, key: string | number): string {
  if (typeof key === 'number') return `${parent}[${key}]`
  return /^[A-Za-z_$][\w$]*$/.test(key) ? `${parent}.${key}` : `${parent}[${JSON.stringify(key)}]`
}

type PathStep = { kind: 'key'; key: string } | { kind: 'index'; index: number } | { kind: 'all' } | { kind: 'deep'; key: string }

function parsePath(path: string): Result<PathStep[]> {
  const p = path.trim()
  if (!p.startsWith('$')) return { ok: false, error: 'A path starts with $, for example $.items[0].id' }
  const steps: PathStep[] = []
  let i = 1
  while (i < p.length) {
    if (p.startsWith('..', i)) {
      const m = /^\.\.([A-Za-z_$][\w$-]*)/.exec(p.slice(i))
      if (!m) return { ok: false, error: `Expected a name after .. at ${i + 1}.` }
      steps.push({ kind: 'deep', key: m[1] })
      i += m[0].length
    } else if (p[i] === '.') {
      const m = /^\.(\*|[A-Za-z_$][\w$-]*)/.exec(p.slice(i))
      if (!m) return { ok: false, error: `Expected a name after . at ${i + 1}.` }
      steps.push(m[1] === '*' ? { kind: 'all' } : { kind: 'key', key: m[1] })
      i += m[0].length
    } else if (p[i] === '[') {
      const m = /^\[\s*(\*|-?\d+|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*\]/.exec(p.slice(i))
      if (!m) return { ok: false, error: `Expected [number], [*] or ["name"] at ${i + 1}.` }
      const t = m[1]
      if (t === '*') steps.push({ kind: 'all' })
      else if (/^-?\d+$/.test(t)) steps.push({ kind: 'index', index: Number(t) })
      else steps.push({ kind: 'key', key: t.startsWith('"') ? (JSON.parse(t) as string) : t.slice(1, -1) })
      i += m[0].length
    } else return { ok: false, error: `Unexpected "${p[i]}" at ${i + 1}.` }
  }
  return { ok: true, value: steps }
}

/** A small JSONPath: $.a.b, [0], [-1], [*], .*, ["name"], ..name (anywhere below). */
export function queryJson(value: unknown, path: string): Result<{ path: string; value: unknown }[]> {
  const steps = parsePath(path)
  if (!steps.ok) return steps
  let cur: { path: string; value: unknown }[] = [{ path: '$', value }]
  for (const s of steps.value) {
    const next: { path: string; value: unknown }[] = []
    for (const { path: p, value: v } of cur) {
      if (s.kind === 'key') {
        if (v && typeof v === 'object' && !Array.isArray(v) && s.key in v)
          next.push({ path: childPath(p, s.key), value: (v as Record<string, unknown>)[s.key] })
      } else if (s.kind === 'index') {
        if (Array.isArray(v)) {
          const i = s.index < 0 ? v.length + s.index : s.index
          if (i >= 0 && i < v.length) next.push({ path: childPath(p, i), value: v[i] })
        }
      } else if (s.kind === 'all') {
        if (Array.isArray(v)) v.forEach((x, i) => next.push({ path: childPath(p, i), value: x }))
        else if (v && typeof v === 'object')
          for (const [k, x] of Object.entries(v)) next.push({ path: childPath(p, k), value: x })
      } else {
        const walk = (pp: string, vv: unknown) => {
          if (Array.isArray(vv)) vv.forEach((x, i) => walk(childPath(pp, i), x))
          else if (vv && typeof vv === 'object')
            for (const [k, x] of Object.entries(vv)) {
              if (k === s.key) next.push({ path: childPath(pp, k), value: x })
              walk(childPath(pp, k), x)
            }
        }
        walk(p, v)
      }
      if (next.length > 5000) break
    }
    cur = next
  }
  return { ok: true, value: cur }
}

/** If the text is a JSON string that itself holds JSON (common in logs), return the inner JSON. */
export function unwrapJsonString(text: string): Result<string> {
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch {
    return { ok: false, error: 'Not valid JSON.' }
  }
  if (typeof v !== 'string') return { ok: false, error: 'This is not a JSON string ("…"), so there is nothing to unwrap.' }
  try {
    return { ok: true, value: JSON.stringify(JSON.parse(v), null, 2) }
  } catch {
    return { ok: false, error: 'The string does not contain JSON.' }
  }
}

export function escapeJsonString(text: string): string {
  return JSON.stringify(text)
}

// ---- JSON compare ------------------------------------------------------------------------

export interface CompareOptions {
  ignoreArrayOrder: boolean
  ignoreKeys: string[]
  /** "1" equals 1 and "true" equals true (APIs often change the type). */
  looseTypes: boolean
}

export interface Difference {
  path: string
  kind: 'added' | 'removed' | 'changed' | 'type'
  left?: unknown
  right?: unknown
}

const kindOf = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v)

function canonical(v: unknown, o: CompareOptions): string {
  if (Array.isArray(v)) {
    const items = v.map((x) => canonical(x, o))
    return `[${(o.ignoreArrayOrder ? items.sort() : items).join(',')}]`
  }
  if (v && typeof v === 'object')
    return `{${Object.keys(v)
      .filter((k) => !o.ignoreKeys.includes(k))
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k], o)}`)
      .join(',')}}`
  if (o.looseTypes && (typeof v === 'number' || typeof v === 'boolean')) return JSON.stringify(String(v))
  return JSON.stringify(v)
}

function sameScalar(a: unknown, b: unknown, o: CompareOptions): boolean {
  if (a === b) return true
  return o.looseTypes && (typeof a === 'number' || typeof a === 'boolean' || typeof a === 'string') && String(a) === String(b)
}

export function compareJsonWith(left: unknown, right: unknown, o: CompareOptions, path = '$', out: Difference[] = []): Difference[] {
  if (out.length >= 1000) return out
  const lt = kindOf(left)
  const rt = kindOf(right)
  const scalar = (t: string) => t !== 'array' && t !== 'object'
  if (scalar(lt) && scalar(rt)) {
    if (!sameScalar(left, right, o)) out.push({ path, kind: lt === rt || o.looseTypes ? 'changed' : 'type', left, right })
  } else if (lt !== rt) {
    out.push({ path, kind: 'type', left, right })
  } else if (lt === 'array') {
    const a = left as unknown[]
    const b = right as unknown[]
    if (o.ignoreArrayOrder) {
      // Match items by content; report what is left over on each side.
      const pool = b.map((x, i) => ({ key: canonical(x, o), i, used: false }))
      a.forEach((x, i) => {
        const k = canonical(x, o)
        const hit = pool.find((p) => !p.used && p.key === k)
        if (hit) hit.used = true
        else out.push({ path: `${path}[${i}]`, kind: 'removed', left: x })
      })
      pool.filter((p) => !p.used).forEach((p) => out.push({ path: `${path}[${p.i}]`, kind: 'added', right: b[p.i] }))
    } else {
      for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const p = `${path}[${i}]`
        if (i >= a.length) out.push({ path: p, kind: 'added', right: b[i] })
        else if (i >= b.length) out.push({ path: p, kind: 'removed', left: a[i] })
        else compareJsonWith(a[i], b[i], o, p, out)
      }
    }
  } else {
    const a = left as Record<string, unknown>
    const b = right as Record<string, unknown>
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !o.ignoreKeys.includes(k)).sort()
    for (const k of keys) {
      const p = childPath(path, k)
      if (!(k in a)) out.push({ path: p, kind: 'added', right: b[k] })
      else if (!(k in b)) out.push({ path: p, kind: 'removed', left: a[k] })
      else compareJsonWith(a[k], b[k], o, p, out)
    }
  }
  return out
}

export function differencesAsText(diffs: Difference[]): string {
  const show = (v: unknown) => (v === undefined ? '' : JSON.stringify(v))
  return diffs
    .map((d) =>
      d.kind === 'added'
        ? `+ ${d.path}: ${show(d.right)}`
        : d.kind === 'removed'
          ? `- ${d.path}: ${show(d.left)}`
          : `~ ${d.path}: ${show(d.left)} → ${show(d.right)}${d.kind === 'type' ? ' (type changed)' : ''}`,
    )
    .join('\n')
}

// ---- XML ---------------------------------------------------------------------------------

export function parseXml(text: string): Result<Document> {
  if (!text.trim()) return { ok: false, error: 'Paste some XML first.' }
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  const err = doc.getElementsByTagName('parsererror')[0]
  if (err) {
    const inner = err.querySelector('div')?.textContent ?? err.textContent ?? ''
    return { ok: false, error: 'Not valid XML: ' + inner.replace(/\s+/g, ' ').trim() }
  }
  return { ok: true, value: doc }
}

function escText(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
function escAttr(s: string) {
  return escText(s).replace(/"/g, '&quot;')
}

/** Pretty print or minify. Text-only elements stay on one line; comments, CDATA and PIs are kept. */
export function serializeXml(doc: Document, indent: Indent, source = ''): string {
  const unit = indent === 'minify' ? '' : indent === 'tab' ? '\t' : ' '.repeat(Number(indent))
  const nl = indent === 'minify' ? '' : '\n'
  const out: string[] = []
  // The browser drops the <?xml …?> declaration when it parses; keep the one from the source.
  const decl = /^\s*(<\?xml[^?]*\?>)/.exec(source)
  if (decl) out.push(decl[1])
  const walk = (node: Node, depth: number) => {
    const pad = unit.repeat(depth)
    if (node.nodeType === 1) {
      const el = node as Element
      const attrs = Array.from(el.attributes)
        .map((a) => ` ${a.name}="${escAttr(a.value)}"`)
        .join('')
      const kids = Array.from(el.childNodes).filter((c) => !(c.nodeType === 3 && !c.nodeValue?.trim()))
      if (!kids.length) out.push(`${pad}<${el.tagName}${attrs}/>`)
      else if (kids.length === 1 && kids[0].nodeType === 3)
        out.push(`${pad}<${el.tagName}${attrs}>${escText(kids[0].nodeValue!.trim())}</${el.tagName}>`)
      else {
        out.push(`${pad}<${el.tagName}${attrs}>`)
        kids.forEach((k) => walk(k, depth + 1))
        out.push(`${pad}</${el.tagName}>`)
      }
    } else if (node.nodeType === 3) out.push(pad + escText(node.nodeValue!.trim()))
    else if (node.nodeType === 4) out.push(`${pad}<![CDATA[${node.nodeValue}]]>`)
    else if (node.nodeType === 8) out.push(`${pad}<!--${node.nodeValue}-->`)
    else if (node.nodeType === 7) out.push(`${pad}<?${(node as ProcessingInstruction).target} ${node.nodeValue}?>`)
  }
  Array.from(doc.childNodes).forEach((n) => n.nodeType !== 10 && walk(n, 0))
  return out.join(nl)
}

export interface XmlStats {
  elements: number
  attributes: number
  depth: number
  root: string
  namespaces: string[]
}

export function xmlStats(doc: Document): XmlStats {
  const s: XmlStats = { elements: 0, attributes: 0, depth: 0, root: doc.documentElement.tagName, namespaces: [] }
  const ns = new Set<string>()
  const walk = (el: Element, d: number) => {
    s.elements++
    s.depth = Math.max(s.depth, d)
    s.attributes += el.attributes.length
    if (el.namespaceURI) ns.add(el.namespaceURI)
    Array.from(el.children).forEach((c) => walk(c, d + 1))
  }
  walk(doc.documentElement, 1)
  s.namespaces = [...ns]
  return s
}

/** Run an XPath 1.0 expression (the browser's own engine). Element results come back as XML. */
export function xpathQuery(doc: Document, expr: string): Result<string[]> {
  if (!expr.trim()) return { ok: false, error: 'Enter an XPath, e.g. //CLAIM[@status="DENIED"]/ID' }
  try {
    const r = doc.evaluate(expr, doc, doc.createNSResolver(doc.documentElement), XPathResult.ANY_TYPE, null)
    switch (r.resultType) {
      case XPathResult.NUMBER_TYPE:
        return { ok: true, value: [String(r.numberValue)] }
      case XPathResult.STRING_TYPE:
        return { ok: true, value: [r.stringValue] }
      case XPathResult.BOOLEAN_TYPE:
        return { ok: true, value: [String(r.booleanValue)] }
      default: {
        const out: string[] = []
        for (let n = r.iterateNext(); n && out.length < 1000; n = r.iterateNext())
          out.push(n.nodeType === 1 ? new XMLSerializer().serializeToString(n) : (n.nodeValue ?? n.textContent ?? ''))
        return { ok: true, value: out }
      }
    }
  } catch (e) {
    return { ok: false, error: 'Not a valid XPath: ' + (e instanceof Error ? e.message : String(e)) }
  }
}

/** XML to JSON: attributes as "@name", text as "#text", repeated elements as arrays. */
export function xmlToJson(doc: Document): unknown {
  const conv = (el: Element): unknown => {
    const o: Record<string, unknown> = {}
    for (const a of Array.from(el.attributes)) o['@' + a.name] = a.value
    const kids = Array.from(el.children)
    const text = Array.from(el.childNodes)
      .filter((n) => n.nodeType === 3 || n.nodeType === 4)
      .map((n) => n.nodeValue ?? '')
      .join('')
      .trim()
    if (!kids.length && !el.attributes.length) return text
    if (text) o['#text'] = text
    for (const k of kids) {
      const v = conv(k)
      if (k.tagName in o) {
        const cur = o[k.tagName]
        o[k.tagName] = Array.isArray(cur) ? [...cur, v] : [cur, v]
      } else o[k.tagName] = v
    }
    return o
  }
  return { [doc.documentElement.tagName]: conv(doc.documentElement) }
}

// ---- JWT ---------------------------------------------------------------------------------

export const JWT_CLAIMS: Record<string, string> = {
  iss: 'Issuer: who created the token',
  sub: 'Subject: the user or client it is about',
  aud: 'Audience: which service should accept it',
  exp: 'Expires at',
  nbf: 'Not valid before',
  iat: 'Issued at',
  jti: 'Token id (unique per token)',
  scope: 'Permissions granted',
  scp: 'Permissions granted',
  roles: 'Roles',
  azp: 'Client the token was issued to',
  sid: 'Session id',
  email: 'E-mail address',
  name: 'Name',
  alg: 'Signing algorithm',
  typ: 'Token type',
  kid: 'Which key signed it',
}

export function relativeTime(ms: number, now = Date.now()): string {
  const diff = ms - now
  const abs = Math.abs(diff)
  const units: [number, string][] = [
    [86400000 * 365, 'year'],
    [86400000 * 30, 'month'],
    [86400000, 'day'],
    [3600000, 'hour'],
    [60000, 'minute'],
    [1000, 'second'],
  ]
  for (const [size, name] of units) {
    if (abs >= size || name === 'second') {
      const n = Math.round(abs / size)
      const s = `${n} ${name}${n === 1 ? '' : 's'}`
      return abs < 1000 ? 'now' : diff > 0 ? `in ${s}` : `${s} ago`
    }
  }
  return ''
}

function b64urlBytes(s: string): Uint8Array {
  const clean = s.replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(clean + '='.repeat((4 - (clean.length % 4)) % 4))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

function pemBytes(pem: string): Uint8Array | null {
  const m = /-----BEGIN ([A-Z ]+)-----([\s\S]+?)-----END \1-----/.exec(pem)
  if (!m) return null
  return Uint8Array.from(atob(m[2].replace(/\s+/g, '')), (c) => c.charCodeAt(0))
}

export type VerifyResult = { ok: true; valid: boolean; note: string } | { ok: false; error: string }

/** Verify a JWT signature with WebCrypto: HS256/384/512 with a secret, RS*, PS* and ES* with a public key (PEM). */
export async function verifyJwt(token: string, key: string): Promise<VerifyResult> {
  const parts = token.trim().split('.')
  if (parts.length !== 3) return { ok: false, error: 'A JWT has three parts separated by dots.' }
  let alg = ''
  const head = base64Decode(parts[0])
  if (!head.ok) return { ok: false, error: 'The header is not valid Base64URL.' }
  try {
    alg = String((JSON.parse(head.value) as { alg?: unknown }).alg ?? '')
  } catch {
    return { ok: false, error: 'The header is not JSON.' }
  }
  if (!alg || alg === 'none') return { ok: true, valid: false, note: 'alg is "none": the token is not signed. A server must refuse it.' }
  const data = new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
  let sig: Uint8Array
  try {
    sig = b64urlBytes(parts[2])
  } catch {
    return { ok: false, error: 'The signature is not valid Base64URL.' }
  }
  const bits = alg.slice(2)
  const hash = `SHA-${bits}`
  if (!['256', '384', '512'].includes(bits)) return { ok: false, error: `Algorithm ${alg} is not supported here.` }
  try {
    if (alg.startsWith('HS')) {
      if (!key) return { ok: false, error: 'Enter the secret to check an HS signature.' }
      const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash }, false, ['verify'])
      const valid = await crypto.subtle.verify('HMAC', k, sig as BufferSource, data)
      return { ok: true, valid, note: valid ? 'Signature matches this secret.' : 'Signature does NOT match this secret.' }
    }
    const der = pemBytes(key)
    if (!der) return { ok: false, error: 'Paste the public key in PEM form (-----BEGIN PUBLIC KEY----- …).' }
    let params: RsaHashedImportParams | EcKeyImportParams
    let verify: AlgorithmIdentifier | RsaPssParams | EcdsaParams
    if (alg.startsWith('RS')) {
      params = { name: 'RSASSA-PKCS1-v1_5', hash }
      verify = 'RSASSA-PKCS1-v1_5'
    } else if (alg.startsWith('PS')) {
      params = { name: 'RSA-PSS', hash }
      verify = { name: 'RSA-PSS', saltLength: Number(bits) / 8 }
    } else if (alg.startsWith('ES')) {
      const curve = { '256': 'P-256', '384': 'P-384', '512': 'P-521' }[bits]!
      params = { name: 'ECDSA', namedCurve: curve }
      verify = { name: 'ECDSA', hash }
    } else return { ok: false, error: `Algorithm ${alg} is not supported here.` }
    const k = await crypto.subtle.importKey('spki', der as BufferSource, params, false, ['verify'])
    const valid = await crypto.subtle.verify(verify, k, sig as BufferSource, data)
    return { ok: true, valid, note: valid ? 'Signature matches this public key.' : 'Signature does NOT match this public key.' }
  } catch (e) {
    return { ok: false, error: 'The key could not be used: ' + (e instanceof Error ? e.message : String(e)) }
  }
}

// ---- Base64, URL, HTML entities, hex ----------------------------------------------------

export function bytesToBase64(bytes: Uint8Array, urlSafe = false): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  const b = btoa(bin)
  return urlSafe ? b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b
}

export function base64ToBytes(text: string): Result<Uint8Array> {
  let clean = text.trim()
  const dataUri = /^data:([^;,]+)?(;[^,]*)?,/.exec(clean)
  if (dataUri) clean = clean.slice(dataUri[0].length)
  clean = clean.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')
  if (!/^[A-Za-z0-9+/]*=*$/.test(clean)) return { ok: false, error: 'Not valid Base64: it has characters other than A–Z, a–z, 0–9, +, / and =.' }
  try {
    const bin = atob(clean + '='.repeat((4 - (clean.length % 4)) % 4))
    return { ok: true, value: Uint8Array.from(bin, (c) => c.charCodeAt(0)) }
  } catch {
    return { ok: false, error: 'Not valid Base64 (wrong length or padding).' }
  }
}

export interface FileKind {
  label: string
  ext: string
  mime: string
}

/** What a byte sequence is, from its first bytes (magic numbers). */
export function sniffBytes(b: Uint8Array): FileKind | null {
  const starts = (...sig: number[]) => sig.every((x, i) => b[i] === x)
  const ascii = (s: string) => [...s].every((c, i) => b[i] === c.charCodeAt(0))
  if (ascii('%PDF')) return { label: 'PDF document', ext: 'pdf', mime: 'application/pdf' }
  if (starts(0x89, 0x50, 0x4e, 0x47)) return { label: 'PNG image', ext: 'png', mime: 'image/png' }
  if (starts(0xff, 0xd8, 0xff)) return { label: 'JPEG image', ext: 'jpg', mime: 'image/jpeg' }
  if (ascii('GIF8')) return { label: 'GIF image', ext: 'gif', mime: 'image/gif' }
  if (starts(0x50, 0x4b, 0x03, 0x04)) return { label: 'ZIP archive (also .xlsx, .docx)', ext: 'zip', mime: 'application/zip' }
  if (starts(0x1f, 0x8b)) return { label: 'GZIP archive', ext: 'gz', mime: 'application/gzip' }
  if (ascii('RIFF') && b[8] === 0x57 && b[9] === 0x45) return { label: 'WEBP image', ext: 'webp', mime: 'image/webp' }
  return null
}

export function bytesToText(b: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b)
  } catch {
    return null
  }
}

export function textKind(text: string): FileKind {
  const t = text.trimStart()
  if (t.startsWith('<?xml') || /^<[A-Za-z]/.test(t)) return { label: 'XML or HTML text', ext: 'xml', mime: 'application/xml' }
  if (t.startsWith('{') || t.startsWith('[')) return { label: 'JSON text', ext: 'json', mime: 'application/json' }
  return { label: 'Text', ext: 'txt', mime: 'text/plain' }
}

export interface UrlParts {
  protocol: string
  host: string
  port: string
  path: string
  hash: string
  params: [string, string][]
}

export function parseUrl(text: string): Result<UrlParts> {
  try {
    const u = new URL(text.trim())
    return {
      ok: true,
      value: {
        protocol: u.protocol.replace(':', ''),
        host: u.hostname,
        port: u.port,
        path: decodeURIComponent(u.pathname),
        hash: u.hash,
        params: [...u.searchParams.entries()],
      },
    }
  } catch {
    return { ok: false, error: 'Not a full URL (it should start with http:// or https://).' }
  }
}

export function htmlEncode(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

export function htmlDecode(text: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', ntilde: 'ñ', Ntilde: 'Ñ' }
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : m
    }
    return named[e] ?? m
  })
}

export function toHex(bytes: Uint8Array, sep = ' '): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(sep)
}

export function fromHex(text: string): Result<Uint8Array> {
  const clean = text.replace(/0x/gi, '').replace(/[\s:,-]/g, '')
  if (!/^[0-9a-f]*$/i.test(clean) || clean.length % 2) return { ok: false, error: 'Not valid hex: use pairs of 0–9 and a–f.' }
  return { ok: true, value: Uint8Array.from(clean.match(/../g) ?? [], (h) => parseInt(h, 16)) }
}

// ---- Hashes ------------------------------------------------------------------------------

/** MD5 (RFC 1321). Not for security; still common for file checksums. */
export function md5(bytes: Uint8Array): string {
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0)
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
  const len = bytes.length
  const padded = new Uint8Array(((len + 8) >> 6) * 64 + 64)
  padded.set(bytes)
  padded[len] = 0x80
  const bitLen = len * 8
  const view = new DataView(padded.buffer)
  view.setUint32(padded.length - 8, bitLen >>> 0, true)
  view.setUint32(padded.length - 4, Math.floor(bitLen / 2 ** 32), true)
  let a0 = 0x67452301
  let b0 = 0xefcdab89
  let c0 = 0x98badcfe
  let d0 = 0x10325476
  for (let off = 0; off < padded.length; off += 64) {
    let a = a0
    let b = b0
    let c = c0
    let d = d0
    for (let i = 0; i < 64; i++) {
      let f: number
      let g: number
      if (i < 16) {
        f = (b & c) | (~b & d)
        g = i
      } else if (i < 32) {
        f = (d & b) | (~d & c)
        g = (5 * i + 1) % 16
      } else if (i < 48) {
        f = b ^ c ^ d
        g = (3 * i + 5) % 16
      } else {
        f = c ^ (b | ~d)
        g = (7 * i) % 16
      }
      const tmp = d
      d = c
      c = b
      const sum = (a + f + K[i] + view.getUint32(off + g * 4, true)) >>> 0
      const s = S[(i >> 4) * 4 + (i % 4)]
      b = (b + ((sum << s) | (sum >>> (32 - s)))) >>> 0
      a = tmp
    }
    a0 = (a0 + a) >>> 0
    b0 = (b0 + b) >>> 0
    c0 = (c0 + c) >>> 0
    d0 = (d0 + d) >>> 0
  }
  const out = new Uint8Array(16)
  const ov = new DataView(out.buffer)
  ;[a0, b0, c0, d0].forEach((w, i) => ov.setUint32(i * 4, w, true))
  return toHex(out, '')
}

export const HASH_ALGOS = ['MD5', 'SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const
export type HashAlgo = (typeof HASH_ALGOS)[number]

export async function hashBytes(bytes: Uint8Array, algo: HashAlgo, hmacKey = ''): Promise<Uint8Array> {
  if (algo === 'MD5') {
    if (hmacKey) throw new Error('HMAC is offered for the SHA algorithms only.')
    return Uint8Array.from(md5(bytes).match(/../g)!, (h) => parseInt(h, 16))
  }
  if (hmacKey) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(hmacKey), { name: 'HMAC', hash: algo }, false, ['sign'])
    return new Uint8Array(await crypto.subtle.sign('HMAC', k, bytes as BufferSource))
  }
  return new Uint8Array(await crypto.subtle.digest(algo, bytes as BufferSource))
}

/** Which algorithm and encoding an expected checksum looks like, and whether it matches one of ours. */
export function matchChecksum(expected: string, results: Record<string, Uint8Array>): string | null {
  const e = expected.trim()
  if (!e) return null
  for (const [algo, bytes] of Object.entries(results)) {
    if (e.toLowerCase() === toHex(bytes, '')) return algo
    if (e === bytesToBase64(bytes) || e === bytesToBase64(bytes, true)) return algo
  }
  return ''
}

// ---- Text diff ---------------------------------------------------------------------------

export interface DiffOptions {
  ignoreWhitespace: boolean
  ignoreCase: boolean
}

export interface DiffRow {
  kind: 'same' | 'added' | 'removed' | 'changed'
  left: string | null
  right: string | null
  leftNo: number | null
  rightNo: number | null
}

export const MAX_DIFF = 5000

function lcsTable(x: string[], y: string[]): Uint16Array[] {
  const t = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1))
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1])
  return t
}

/** Side-by-side rows. A removed line followed by an added line is paired as "changed". */
export function diffRows(a: string, b: string, o: DiffOptions): Result<DiffRow[]> {
  const x = a.split('\n')
  const y = b.split('\n')
  if (x.length > MAX_DIFF || y.length > MAX_DIFF) return { ok: false, error: `Each text can have at most ${MAX_DIFF} lines.` }
  const norm = (s: string) => {
    let t = o.ignoreWhitespace ? s.replace(/\s+/g, ' ').trim() : s
    if (o.ignoreCase) t = t.toLowerCase()
    return t
  }
  const nx = x.map(norm)
  const ny = y.map(norm)
  const t = lcsTable(nx, ny)
  const ops: { kind: 'same' | 'added' | 'removed'; i: number; j: number }[] = []
  let i = 0
  let j = 0
  while (i < x.length && j < y.length) {
    if (nx[i] === ny[j]) ops.push({ kind: 'same', i: i++, j: j++ })
    else if (t[i + 1][j] >= t[i][j + 1]) ops.push({ kind: 'removed', i: i++, j: -1 })
    else ops.push({ kind: 'added', i: -1, j: j++ })
  }
  while (i < x.length) ops.push({ kind: 'removed', i: i++, j: -1 })
  while (j < y.length) ops.push({ kind: 'added', i: -1, j: j++ })
  const rows: DiffRow[] = []
  for (let k = 0; k < ops.length; ) {
    if (ops[k].kind === 'same') {
      rows.push({ kind: 'same', left: x[ops[k].i], right: y[ops[k].j], leftNo: ops[k].i + 1, rightNo: ops[k].j + 1 })
      k++
      continue
    }
    const rem: number[] = []
    const add: number[] = []
    while (k < ops.length && ops[k].kind !== 'same') {
      if (ops[k].kind === 'removed') rem.push(ops[k].i)
      else add.push(ops[k].j)
      k++
    }
    for (let n = 0; n < Math.max(rem.length, add.length); n++) {
      const l = rem[n]
      const r = add[n]
      if (l !== undefined && r !== undefined) rows.push({ kind: 'changed', left: x[l], right: y[r], leftNo: l + 1, rightNo: r + 1 })
      else if (l !== undefined) rows.push({ kind: 'removed', left: x[l], right: null, leftNo: l + 1, rightNo: null })
      else rows.push({ kind: 'added', left: null, right: y[r], leftNo: null, rightNo: r + 1 })
    }
  }
  return { ok: true, value: rows }
}

export interface Segment {
  text: string
  changed: boolean
}

/** Word-level difference inside one changed line pair. */
export function inlineDiff(a: string, b: string): { left: Segment[]; right: Segment[] } {
  const tok = (s: string) => s.match(/\s+|[\w]+|[^\w\s]/g) ?? []
  const x = tok(a)
  const y = tok(b)
  if (x.length * y.length > 250000) return { left: [{ text: a, changed: true }], right: [{ text: b, changed: true }] }
  const t = lcsTable(x, y)
  const left: Segment[] = []
  const right: Segment[] = []
  const push = (arr: Segment[], text: string, changed: boolean) => {
    const last = arr[arr.length - 1]
    if (last && last.changed === changed) last.text += text
    else arr.push({ text, changed })
  }
  let i = 0
  let j = 0
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) {
      push(left, x[i++], false)
      push(right, y[j++], false)
    } else if (t[i + 1][j] >= t[i][j + 1]) push(left, x[i++], true)
    else push(right, y[j++], true)
  }
  while (i < x.length) push(left, x[i++], true)
  while (j < y.length) push(right, y[j++], true)
  return { left, right }
}

export function unifiedDiff(rows: DiffRow[]): string {
  const out: string[] = []
  for (const r of rows) {
    if (r.kind === 'same') out.push(`  ${r.left}`)
    else {
      if (r.left !== null) out.push(`- ${r.left}`)
      if (r.right !== null) out.push(`+ ${r.right}`)
    }
  }
  return out.join('\n')
}

// ---- Regex -------------------------------------------------------------------------------

export interface RegexHit {
  index: number
  text: string
  groups: { name: string; value: string | undefined }[]
}

export const MAX_REGEX_TEXT = 200_000

export function runRegex(pattern: string, flags: string, text: string, limit = 2000): Result<RegexHit[]> {
  if (text.length > MAX_REGEX_TEXT) return { ok: false, error: `The test text is limited to ${MAX_REGEX_TEXT.toLocaleString()} characters.` }
  let re: RegExp
  try {
    re = new RegExp(pattern, flags)
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid pattern.' }
  }
  const out: RegexHit[] = []
  const toHit = (m: RegExpExecArray | RegExpMatchArray): RegexHit => {
    const names = Object.entries(m.groups ?? {})
    const groups = m.slice(1).map((v, i) => ({ name: String(i + 1), value: v }))
    for (const [name, value] of names) {
      const g = groups.find((x) => x.value === value && /^\d+$/.test(x.name))
      if (g) g.name = `${g.name} (${name})`
    }
    return { index: m.index ?? 0, text: m[0], groups }
  }
  if (!flags.includes('g')) {
    const m = re.exec(text)
    return { ok: true, value: m ? [toHit(m)] : [] }
  }
  for (const m of text.matchAll(re)) {
    out.push(toHit(m))
    if (out.length >= limit) break
  }
  return { ok: true, value: out }
}

export function regexReplace(pattern: string, flags: string, text: string, replacement: string): Result<string> {
  try {
    return { ok: true, value: text.replace(new RegExp(pattern, flags), replacement) }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid pattern.' }
  }
}

/** Split text into plain and matched pieces for highlighting. */
export function highlightPieces(text: string, hits: RegexHit[]): { text: string; hit: number | null }[] {
  const out: { text: string; hit: number | null }[] = []
  let pos = 0
  hits.forEach((h, n) => {
    if (h.index < pos || !h.text.length) return
    if (h.index > pos) out.push({ text: text.slice(pos, h.index), hit: null })
    out.push({ text: h.text, hit: n })
    pos = h.index + h.text.length
  })
  if (pos < text.length) out.push({ text: text.slice(pos), hit: null })
  return out
}

export const REGEX_LIBRARY: { label: string; pattern: string; flags: string; sample: string }[] = [
  { label: 'E-mail address (simple)', pattern: '[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+', flags: 'g', sample: 'test.user+qa@example.com, bad@, x@y.ph' },
  { label: 'PH mobile number', pattern: '(\\+63|0)9\\d{2}[- ]?\\d{3}[- ]?\\d{4}', flags: 'g', sample: '09171234567, +63 917 123 4567, 0917-123-4567' },
  { label: 'Date YYYY-MM-DD', pattern: '\\b(?<year>\\d{4})-(?<month>0[1-9]|1[0-2])-(?<day>0[1-9]|[12]\\d|3[01])\\b', flags: 'g', sample: '2026-02-29 2026-13-01 2026-12-19' },
  { label: 'ISO date and time', pattern: '\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(:\\d{2}(\\.\\d+)?)?(Z|[+-]\\d{2}:?\\d{2})?', flags: 'g', sample: '2026-12-19T08:00:00+08:00 2026-12-19T00:00:00Z' },
  { label: 'UUID', pattern: '[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}', flags: 'gi', sample: 'id=550e8400-e29b-41d4-a716-446655440000' },
  { label: 'IPv4 address', pattern: '\\b((25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(25[0-5]|2[0-4]\\d|1?\\d?\\d)\\b', flags: 'g', sample: '10.0.0.1 256.1.1.1 192.168.1.20' },
  { label: 'Money with 2 decimals', pattern: '^\\d{1,3}(,\\d{3})*\\.\\d{2}$', flags: 'gm', sample: '1,234.50\n1234.5\n12,34.00\n0.99' },
  { label: 'Whitespace at line start or end', pattern: '^[ \\t]+|[ \\t]+$', flags: 'gm', sample: '  leading\ntrailing  \nclean' },
  { label: 'Log line: time, level, message', pattern: '^(?<time>\\S+ \\S+) (?<level>INFO|WARN|ERROR) (?<msg>.*)$', flags: 'gm', sample: '2026-12-19 08:00:01 INFO started\n2026-12-19 08:00:02 ERROR claim 42 failed' },
]

// ---- CSV ---------------------------------------------------------------------------------

export const DELIMITERS = [
  { value: ',', label: 'Comma' },
  { value: ';', label: 'Semicolon' },
  { value: '\t', label: 'Tab' },
  { value: '|', label: 'Pipe' },
] as const

/** The delimiter that gives the most consistent column count over the first lines. */
export function detectDelimiter(text: string): string {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 20)
  let best = ','
  let bestScore = -1
  for (const { value } of DELIMITERS) {
    const counts = lines.map((l) => parseDelimited(l, value)[0]?.length ?? 0)
    if (!counts.length || counts[0] < 2) continue
    const same = counts.filter((c) => c === counts[0]).length
    const score = same * 100 + counts[0]
    if (score > bestScore) {
      bestScore = score
      best = value
    }
  }
  return best
}

export function parseDelimited(text: string, delim: string): string[][] {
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
    } else if (c === '"' && cell === '') quoted = true
    else if (c === delim) {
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
  return rows.filter((r) => !(r.length === 1 && r[0] === ''))
}

export interface ColumnProfile {
  name: string
  type: 'number' | 'date' | 'text' | 'empty' | 'mixed'
  empty: number
  unique: number
  spaces: number
  min: string
  max: string
}

export function profileColumns(header: string[], rows: string[][]): ColumnProfile[] {
  return header.map((name, c) => {
    const vals = rows.map((r) => r[c] ?? '')
    const filled = vals.filter((v) => v.trim() !== '')
    const isNum = (v: string) => /^-?\d+(\.\d+)?$/.test(v.replace(/,/g, '').trim())
    const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}/.test(v.trim()) || /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(v.trim())
    const nums = filled.filter(isNum).length
    const dates = filled.filter(isDate).length
    const type = !filled.length ? 'empty' : nums === filled.length ? 'number' : dates === filled.length ? 'date' : nums || dates ? 'mixed' : 'text'
    const sorted =
      type === 'number' ? [...filled].sort((a, b) => Number(a.replace(/,/g, '')) - Number(b.replace(/,/g, ''))) : [...filled].sort()
    return {
      name,
      type,
      empty: vals.length - filled.length,
      unique: new Set(filled).size,
      spaces: filled.filter((v) => v !== v.trim()).length,
      min: sorted[0] ?? '',
      max: sorted[sorted.length - 1] ?? '',
    }
  })
}

export function duplicateRowCount(rows: string[][]): number {
  const seen = new Set<string>()
  let dup = 0
  for (const r of rows) {
    const k = JSON.stringify(r)
    if (seen.has(k)) dup++
    else seen.add(k)
  }
  return dup
}

export function rowsToJson(header: string[], rows: string[][]): string {
  return JSON.stringify(
    rows.map((r) => Object.fromEntries(header.map((h, i) => [h || `column${i + 1}`, r[i] ?? '']))),
    null,
    2,
  )
}

export function markdownTable(header: string[], rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => (v === null ? 'NULL' : String(v)).replace(/\|/g, '\\|').replace(/\n/g, ' ')
  return [
    `| ${header.map(cell).join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
    ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`),
  ].join('\n')
}

// ---- Timestamps --------------------------------------------------------------------------

export const ZONES = [
  { value: 'Asia/Manila', label: 'Philippines (Asia/Manila)' },
  { value: 'UTC', label: 'UTC' },
  { value: 'local', label: 'This computer' },
] as const

/** Epoch milliseconds for a wall-clock date and time in a zone ("local" = this computer). */
export function wallClockToEpoch(date: string, time: string, zone: string): Result<number> {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  const t = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(time || '00:00')
  if (!m || !t) return { ok: false, error: 'Pick a date and a time.' }
  const parts = [Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(t[1]), Number(t[2]), Number(t[3] ?? 0)] as const
  if (zone === 'local') return { ok: true, value: new Date(...parts).getTime() }
  const guess = Date.UTC(...parts)
  // The zone's offset at that moment, from Intl (no extra library).
  const offset = (ms: number) => {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]))
    return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second)) - ms
  }
  return { ok: true, value: guess - offset(guess - offset(guess)) }
}

// ---- HTTP statuses -----------------------------------------------------------------------

export interface HttpStatus {
  code: number
  name: string
  meaning: string
  check: string
}

export const HTTP_STATUS_LIST: HttpStatus[] = [
  { code: 100, name: 'Continue', meaning: 'The server got the headers; send the body.', check: 'Rarely seen in tools; only matters for large uploads with Expect: 100-continue.' },
  { code: 101, name: 'Switching Protocols', meaning: 'Upgrading the connection, usually to WebSocket.', check: 'Normal for WebSocket. If a page that should be live does not update, look for this in the Network tab.' },
  { code: 200, name: 'OK', meaning: 'The request worked and the response has the result.', check: 'A 200 is not proof: check the body. Some APIs return 200 with an error inside.' },
  { code: 201, name: 'Created', meaning: 'Something new was created.', check: 'Check the Location header or the returned id, then GET it to confirm it was saved correctly.' },
  { code: 202, name: 'Accepted', meaning: 'Queued for later processing; not done yet.', check: 'Test what happens later: the status endpoint, the final result, and what the user sees meanwhile.' },
  { code: 204, name: 'No Content', meaning: 'It worked and there is nothing to send back.', check: 'Common after delete or update. Confirm the change with a GET.' },
  { code: 206, name: 'Partial Content', meaning: 'Only part of the file was sent (Range request).', check: 'Normal for video and large downloads. A broken download may resume wrongly.' },
  { code: 301, name: 'Moved Permanently', meaning: 'The resource lives at a new URL for good.', check: 'Browsers cache it. Check old links and bookmarks still land on the right page.' },
  { code: 302, name: 'Found', meaning: 'Temporary redirect to another URL.', check: 'Common after login. Check where it sends you, and that it never sends you to another site (open redirect).' },
  { code: 304, name: 'Not Modified', meaning: 'Your cached copy is still current.', check: 'If an update does not show, a stale cache may be the cause: test with a hard reload.' },
  { code: 307, name: 'Temporary Redirect', meaning: 'Like 302, but the method and body are kept.', check: 'A POST is repeated at the new URL. Check it is not submitted twice.' },
  { code: 308, name: 'Permanent Redirect', meaning: 'Like 301, but the method and body are kept.', check: 'Same as 307, permanently.' },
  { code: 400, name: 'Bad Request', meaning: 'The request is malformed: wrong JSON, missing or invalid fields.', check: 'Expected for bad input in negative tests. The message should say which field is wrong.' },
  { code: 401, name: 'Unauthorized', meaning: 'Not logged in, or the token is missing, expired or invalid.', check: 'Check the token expiry (JWT decode). The app should send the user to log in, not show a blank page.' },
  { code: 403, name: 'Forbidden', meaning: 'Logged in, but not allowed to do this.', check: "Access-control tests: another user's record or an admin action should give 403 (or 404)." },
  { code: 404, name: 'Not Found', meaning: 'Nothing at this URL, or the record does not exist (or is hidden from you).', check: 'Check the URL and id. Some APIs return 404 instead of 403 on purpose, to hide that a record exists.' },
  { code: 405, name: 'Method Not Allowed', meaning: 'The URL exists but not for this method (e.g. DELETE).', check: 'The Allow header lists the methods that work.' },
  { code: 406, name: 'Not Acceptable', meaning: 'The server cannot answer in the format asked for (Accept header).', check: 'Check the Accept header the client sends.' },
  { code: 408, name: 'Request Timeout', meaning: 'The client took too long to send the request.', check: 'Slow network or big upload. Test the retry behaviour.' },
  { code: 409, name: 'Conflict', meaning: 'Clashes with the current state, e.g. a duplicate or an edit conflict.', check: 'Test double submit, two users editing the same record, and re-creating an existing record.' },
  { code: 410, name: 'Gone', meaning: 'It existed but was removed on purpose.', check: 'Expected for retired endpoints or deleted shared links.' },
  { code: 411, name: 'Length Required', meaning: 'The body needs a Content-Length header.', check: 'Usually a client or proxy problem.' },
  { code: 412, name: 'Precondition Failed', meaning: 'An If-Match/If-Unmodified-Since check failed (someone changed it first).', check: 'Optimistic locking: test saving after another user changed the record.' },
  { code: 413, name: 'Content Too Large', meaning: 'The upload or body is bigger than the server accepts.', check: 'Boundary test the size limit: just under, at, and just over. The message should say the limit.' },
  { code: 414, name: 'URI Too Long', meaning: 'The URL is too long (often a huge query string).', check: 'Try long search terms or many filters.' },
  { code: 415, name: 'Unsupported Media Type', meaning: 'Wrong Content-Type or file type.', check: 'Upload tests: wrong extension, renamed file, missing Content-Type.' },
  { code: 422, name: 'Unprocessable Content', meaning: 'Well-formed, but the values break a rule (validation error).', check: 'Business-rule tests. The response should name each failing field.' },
  { code: 423, name: 'Locked', meaning: 'The resource is locked.', check: 'Test what the user sees and when the lock is released.' },
  { code: 426, name: 'Upgrade Required', meaning: 'The client must switch protocol (e.g. a newer app version or TLS).', check: 'Old app versions should show a clear "please update".' },
  { code: 429, name: 'Too Many Requests', meaning: 'Rate limit hit; wait and retry.', check: 'Check Retry-After, and that the app backs off instead of hammering the server.' },
  { code: 431, name: 'Request Header Fields Too Large', meaning: 'Headers are too big, often too many cookies.', check: 'Clear cookies and retry. A defect if normal use causes it.' },
  { code: 451, name: 'Unavailable For Legal Reasons', meaning: 'Blocked for legal reasons.', check: 'Rare.' },
  { code: 500, name: 'Internal Server Error', meaning: 'The server failed.', check: 'Always a defect: capture the time, request and correlation id so developers can find the log.' },
  { code: 501, name: 'Not Implemented', meaning: 'The server does not support this feature or method.', check: 'Expected for unfinished endpoints; a defect in production.' },
  { code: 502, name: 'Bad Gateway', meaning: 'A proxy got a bad answer from the server behind it.', check: 'The app behind the proxy crashed or restarted. Note the time and retry.' },
  { code: 503, name: 'Service Unavailable', meaning: 'The server or a dependency is down or overloaded.', check: 'Maintenance or overload. Check the user sees a friendly message and the app recovers.' },
  { code: 504, name: 'Gateway Timeout', meaning: 'A proxy waited too long for the server behind it.', check: 'A slow query or external call. Note what you did and how long it took; try smaller data.' },
  { code: 505, name: 'HTTP Version Not Supported', meaning: 'The server does not support this HTTP version.', check: 'Rare; client or proxy configuration.' },
]

export const STATUS_CLASSES = [
  { prefix: 1, label: '1xx Info' },
  { prefix: 2, label: '2xx Success' },
  { prefix: 3, label: '3xx Redirect' },
  { prefix: 4, label: '4xx Client error' },
  { prefix: 5, label: '5xx Server error' },
] as const

// ---- cURL --------------------------------------------------------------------------------

/** Headers a browser adds to every request: noise in a ticket. */
export const BROWSER_NOISE = /^(sec-ch-ua.*|sec-fetch-.*|accept-language|accept-encoding|user-agent|priority|dnt|pragma|cache-control|connection|upgrade-insecure-requests|referer|origin)$/i

export interface CurlRequest {
  method: string
  url: string
  query: [string, string][]
  headers: [string, string][]
  body: string | null
  notes: string[]
}

/** The same request with browser noise headers dropped and secrets masked (for the ticket text). */
export function tidyRequest<T extends CurlRequest>(req: T, dropNoise: boolean): T {
  return { ...req, headers: dropNoise ? req.headers.filter(([k]) => !BROWSER_NOISE.test(k)) : req.headers }
}

const shq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`

/** A short, clean cURL command to paste in a ticket or Postman (Import > Raw text). */
export function cleanCurl(req: CurlRequest, hide: (name: string, value: string) => string, hideSecrets = true): string {
  const u = new URL(req.url)
  for (const [k, v] of req.query) u.searchParams.append(k, hide(k, v))
  const lines = [`curl -X ${req.method} ${shq(u.toString())}`]
  for (const [k, v] of req.headers) lines.push(`  -H ${shq(`${k}: ${hide(k, v)}`)}`)
  if (req.body !== null) lines.push(`  --data-raw ${shq(maskBody(req.body, hideSecrets, false))}`)
  return lines.join(' \\\n')
}
