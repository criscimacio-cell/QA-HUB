// HAR analyser: reads a HAR file saved from browser DevTools (Network tab → Save all as HAR).
// Everything runs in the browser. HAR files hold cookies and tokens, so output hides them by default.
import { isSecretName, maskBody } from './qaTools'

export const HIDDEN = '•••• (hidden)'

export interface HarHeader {
  name: string
  value: string
}

export interface HarEntry {
  index: number
  method: string
  url: string
  host: string
  path: string
  status: number
  statusText: string
  /** Request type as Chrome records it (xhr, fetch, document, script…), or '' when absent. */
  type: string
  mime: string
  /** Bytes received (transfer size when recorded, else body size), or -1 when unknown. */
  size: number
  timeMs: number
  startMs: number
  startedIso: string
  requestHeaders: HarHeader[]
  responseHeaders: HarHeader[]
  query: HarHeader[]
  requestBody: string
  responseBody: string
  /** True when the response body was saved Base64-encoded (images, files). */
  responseBase64: boolean
  timings: { name: string; ms: number }[]
  serverIp: string
  /** How many requests in the file share this method, URL and body (1 = unique). */
  sameCount: number
}

export interface HarFile {
  entries: HarEntry[]
  creator: string
  pages: number
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' ? (v as Obj) : {})
const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v))
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : -1)
const headers = (v: unknown): HarHeader[] =>
  Array.isArray(v) ? v.map((h) => ({ name: str(obj(h).name), value: str(obj(h).value) })).filter((h) => h.name) : []

export function parseHar(text: string): { ok: true; value: HarFile } | { ok: false; error: string } {
  let data: unknown
  try {
    data = JSON.parse(text.replace(/^\ufeff/, ''))
  } catch {
    return { ok: false, error: 'This is not a HAR file: it is not valid JSON.' }
  }
  const log = obj(obj(data).log)
  if (!Array.isArray(log.entries)) return { ok: false, error: 'This is not a HAR file: there is no log.entries list.' }
  const raw = log.entries as unknown[]
  const entries: HarEntry[] = raw.map((e, index) => {
    const en = obj(e)
    const req = obj(en.request)
    const res = obj(en.response)
    const content = obj(res.content)
    const url = str(req.url)
    let host = ''
    let path = url
    try {
      const u = new URL(url)
      host = u.host
      path = u.pathname + u.search
    } catch {
      // keep the raw URL
    }
    const started = Date.parse(str(en.startedDateTime))
    const t = obj(en.timings)
    const timings = ['blocked', 'dns', 'connect', 'ssl', 'send', 'wait', 'receive']
      .map((name) => ({ name, ms: num(t[name]) }))
      .filter((x) => x.ms >= 0)
    const transfer = num(res._transferSize)
    const bodySize = num(res.bodySize)
    const contentSize = num(content.size)
    return {
      index,
      method: str(req.method).toUpperCase() || 'GET',
      url,
      host,
      path,
      status: Math.max(0, num(res.status)),
      statusText: str(res.statusText),
      type: str(en._resourceType),
      mime: str(content.mimeType).split(';')[0],
      size: transfer >= 0 ? transfer : bodySize >= 0 ? bodySize : contentSize,
      timeMs: Math.max(0, num(en.time)),
      startMs: Number.isNaN(started) ? 0 : started,
      startedIso: str(en.startedDateTime),
      requestHeaders: headers(req.headers),
      responseHeaders: headers(res.headers),
      query: headers(req.queryString),
      requestBody: str(obj(req.postData).text),
      responseBody: str(content.text),
      responseBase64: str(content.encoding) === 'base64',
      timings,
      serverIp: str(en.serverIPAddress),
      sameCount: 1,
    }
  })
  const groups = new Map<string, number>()
  const key = (x: HarEntry) => `${x.method} ${x.url} ${x.requestBody}`
  for (const x of entries) groups.set(key(x), (groups.get(key(x)) ?? 0) + 1)
  for (const x of entries) x.sameCount = groups.get(key(x))!
  const creator = obj(log.creator)
  return {
    ok: true,
    value: {
      entries,
      creator: [str(creator.name), str(creator.version)].filter(Boolean).join(' '),
      pages: Array.isArray(log.pages) ? log.pages.length : 0,
    },
  }
}

/** Failed = no response (status 0: blocked, cancelled, network error) or 4xx/5xx. */
export const isFailed = (e: HarEntry) => e.status === 0 || e.status >= 400
export const isApi = (e: HarEntry) =>
  e.type === 'xhr' || e.type === 'fetch' || /json|xml|graphql|text\/plain/.test(e.mime) || (!e.type && e.method !== 'GET')

export type HarFilter = 'all' | 'failed' | 'slow' | 'repeated' | 'api'

export function filterEntries(entries: HarEntry[], f: HarFilter, slowMs: number, search: string): HarEntry[] {
  const q = search.trim().toLowerCase()
  return entries.filter((e) => {
    if (f === 'failed' && !isFailed(e)) return false
    if (f === 'slow' && e.timeMs < slowMs) return false
    if (f === 'repeated' && e.sameCount < 2) return false
    if (f === 'api' && !isApi(e)) return false
    if (!q) return true
    return (e.method + ' ' + e.url + ' ' + e.status + ' ' + e.requestBody + ' ' + e.responseBody).toLowerCase().includes(q)
  })
}

export interface HarSummary {
  requests: number
  failed: number
  serverErrors: number
  clientErrors: number
  noResponse: number
  slow: number
  repeated: number
  bytes: number
  spanMs: number
  hosts: { host: string; count: number }[]
}

export function summarize(entries: HarEntry[], slowMs: number): HarSummary {
  const hosts = new Map<string, number>()
  let first = Infinity
  let last = 0
  for (const e of entries) {
    hosts.set(e.host || '(no host)', (hosts.get(e.host || '(no host)') ?? 0) + 1)
    if (e.startMs) {
      first = Math.min(first, e.startMs)
      last = Math.max(last, e.startMs + e.timeMs)
    }
  }
  return {
    requests: entries.length,
    failed: entries.filter(isFailed).length,
    serverErrors: entries.filter((e) => e.status >= 500).length,
    clientErrors: entries.filter((e) => e.status >= 400 && e.status < 500).length,
    noResponse: entries.filter((e) => e.status === 0).length,
    slow: entries.filter((e) => e.timeMs >= slowMs).length,
    repeated: entries.filter((e) => e.sameCount > 1).length,
    bytes: entries.reduce((s, e) => s + Math.max(0, e.size), 0),
    spanMs: first === Infinity ? 0 : Math.round(last - first),
    hosts: [...hosts.entries()].map(([host, count]) => ({ host, count })).sort((a, b) => b.count - a.count),
  }
}

const SECRET_HEADER = /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|x-auth-token|x-csrf-token|x-xsrf-token)$/i

export const hideHeader = (h: HarHeader, on: boolean): HarHeader =>
  on && (SECRET_HEADER.test(h.name) || isSecretName(h.name)) ? { name: h.name, value: HIDDEN } : h

/** The URL with secret-looking query values hidden. */
export function hideUrl(url: string, on: boolean): string {
  if (!on) return url
  try {
    const u = new URL(url)
    for (const [k] of [...u.searchParams]) if (isSecretName(k) || /^(code|sig|key|access_token|id_token)$/i.test(k)) u.searchParams.set(k, 'HIDDEN')
    return u.toString()
  } catch {
    return url
  }
}

/** Path and query only (for tables), with secrets hidden. */
export function hidePath(e: HarEntry, on: boolean): string {
  if (!on) return e.path
  try {
    const u = new URL(hideUrl(e.url, true))
    return u.pathname + u.search
  } catch {
    return e.path
  }
}

export const hideBody = (body: string, on: boolean) => (body ? maskBody(body, on, false) : '')

export const showBytes = (n: number) =>
  n < 0 ? '?' : n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`

export const showMs = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms)} ms`)

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + `\n… (${s.length - n} more characters cut)` : s)

/** A request written up for a defect ticket. Secrets hidden when `hide`. */
export function entryForTicket(e: HarEntry, hide: boolean, bodyLimit = 2000): string {
  const lines = [
    `Request: ${e.method} ${hideUrl(e.url, hide)}`,
    `Response: ${e.status === 0 ? 'none (blocked, cancelled or network error)' : `${e.status} ${e.statusText}`.trim()}`,
    `Time: ${showMs(e.timeMs)}${e.startedIso ? ` (started ${e.startedIso})` : ''}`,
  ]
  if (e.sameCount > 1) lines.push(`Sent ${e.sameCount} times in this recording`)
  const reqBody = hideBody(e.requestBody, hide)
  if (reqBody) lines.push('', 'Request body:', clip(reqBody, bodyLimit))
  if (e.responseBody && !e.responseBase64) lines.push('', 'Response body:', clip(hideBody(e.responseBody, hide), bodyLimit))
  else if (e.responseBase64) lines.push('', `Response body: binary (${e.mime || 'unknown type'}), not included`)
  return lines.join('\n')
}

/** A copy of the HAR with secrets hidden (headers, cookies, query, bodies); response bodies optionally removed. */
export function cleanHar(text: string, dropResponseBodies: boolean): string {
  const data = JSON.parse(text.replace(/^\ufeff/, '')) as Obj
  const log = obj(data.log)
  for (const e of (log.entries as unknown[]) ?? []) {
    const en = obj(e)
    for (const part of [obj(en.request), obj(en.response)]) {
      if (Array.isArray(part.headers)) part.headers = (part.headers as HarHeader[]).map((h) => hideHeader(h, true))
      if (Array.isArray(part.cookies)) part.cookies = []
    }
    const req = obj(en.request)
    if (typeof req.url === 'string') req.url = hideUrl(req.url, true)
    if (Array.isArray(req.queryString))
      req.queryString = (req.queryString as HarHeader[]).map((q) => (isSecretName(q.name) ? { ...q, value: 'HIDDEN' } : q))
    const post = obj(req.postData)
    if (typeof post.text === 'string') post.text = hideBody(post.text, true)
    if (Array.isArray(post.params)) post.params = (post.params as HarHeader[]).map((p) => (isSecretName(p.name) ? { ...p, value: HIDDEN } : p))
    const content = obj(obj(en.response).content)
    if (typeof content.text === 'string') {
      if (dropResponseBodies) {
        delete content.text
        delete content.encoding
        content.comment = 'Response body removed by QA Companion'
      } else if (content.encoding !== 'base64') content.text = hideBody(content.text, true)
    }
  }
  return JSON.stringify(data, null, 2)
}
