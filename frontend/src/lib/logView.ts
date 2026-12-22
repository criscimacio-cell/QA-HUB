// Log viewer: splits a log into entries (a stack trace stays with the line that started it),
// finds time and level, groups repeated errors, and hides secrets.

export const LEVELS = ['FATAL', 'ERROR', 'WARN', 'INFO', 'DEBUG', 'TRACE'] as const
export type Level = (typeof LEVELS)[number] | ''

const LEVEL_MAP: Record<string, Level> = {
  FATAL: 'FATAL',
  CRITICAL: 'FATAL',
  CRIT: 'FATAL',
  EMERG: 'FATAL',
  ALERT: 'FATAL',
  ERROR: 'ERROR',
  ERR: 'ERROR',
  SEVERE: 'ERROR',
  WARN: 'WARN',
  WARNING: 'WARN',
  NOTICE: 'INFO',
  INFO: 'INFO',
  DEBUG: 'DEBUG',
  FINE: 'DEBUG',
  FINER: 'TRACE',
  TRACE: 'TRACE',
  VERBOSE: 'TRACE',
}

export interface LogEntry {
  /** 1-based line number where the entry starts. */
  line: number
  time: number | null
  timeText: string
  level: Level
  message: string
  /** Following lines that belong to this entry (stack trace, wrapped text). */
  more: string[]
}

const ISO = /(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:[.,](\d{1,9}))?\s?(Z|[+-]\d{2}:?\d{2})?/
const APACHE = /(\d{2})\/([A-Z][a-z]{2})\/(\d{4}):(\d{2}:\d{2}:\d{2}) ([+-]\d{4})/
const SYSLOG = /^([A-Z][a-z]{2}) {1,2}(\d{1,2}) (\d{2}:\d{2}:\d{2})/
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const LEVEL_WORD = /(?:^|[\s[(|:])(FATAL|CRITICAL|CRIT|EMERG|ALERT|ERROR|ERR|SEVERE|WARN|WARNING|NOTICE|INFO|DEBUG|FINE|FINER|TRACE|VERBOSE)(?=[\s\])|:]|$)/
const LEVEL_LOWER = /\[(fatal|critical|crit|error|err|warn|warning|notice|info|debug|trace)\]/i

const offset = (z: string) => (z === 'Z' ? 'Z' : z.length === 5 ? z.slice(0, 3) + ':' + z.slice(3) : z)

/** Finds a timestamp near the start of a line. Times without a zone are read as this computer's local time. */
export function findTime(line: string, year = new Date().getFullYear()): { time: number; text: string; atStart: boolean } | null {
  const head = line.slice(0, 120)
  let m = ISO.exec(head)
  if (m) {
    const frac = (m[3] ?? '').slice(0, 3).padEnd(3, '0')
    const t = Date.parse(`${m[1]}T${m[2]}.${frac}${m[4] ? offset(m[4]) : ''}`)
    if (!Number.isNaN(t)) return { time: t, text: m[0], atStart: m.index <= 2 }
  }
  m = APACHE.exec(head)
  if (m) {
    const mon = String(MONTHS.indexOf(m[2]) + 1).padStart(2, '0')
    const t = Date.parse(`${m[3]}-${mon}-${m[1]}T${m[4]}${offset(m[5])}`)
    if (!Number.isNaN(t)) return { time: t, text: m[0], atStart: m.index <= 2 }
  }
  m = SYSLOG.exec(head)
  if (m && MONTHS.includes(m[1])) {
    const mon = String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')
    const t = Date.parse(`${year}-${mon}-${m[2].padStart(2, '0')}T${m[3]}`)
    if (!Number.isNaN(t)) return { time: t, text: m[0], atStart: true }
  }
  return null
}

export function findLevel(line: string): Level {
  const m = LEVEL_WORD.exec(line.slice(0, 160))
  if (m) return LEVEL_MAP[m[1]]
  const l = LEVEL_LOWER.exec(line.slice(0, 160))
  return l ? LEVEL_MAP[l[1].toUpperCase()] : ''
}

function fromJson(line: string): Omit<LogEntry, 'line' | 'more'> | null {
  if (!line.trimStart().startsWith('{')) return null
  try {
    const o = JSON.parse(line) as Record<string, unknown>
    if (!o || typeof o !== 'object') return null
    const lv = String(o.level ?? o.severity ?? o.lvl ?? o.loglevel ?? '').toUpperCase()
    const pino: Record<string, Level> = { '60': 'FATAL', '50': 'ERROR', '40': 'WARN', '30': 'INFO', '20': 'DEBUG', '10': 'TRACE' }
    const t = o.timestamp ?? o['@timestamp'] ?? o.time ?? o.ts ?? o.date
    let time: number | null = null
    if (typeof t === 'number') time = t > 1e12 ? t : t * 1000
    else if (typeof t === 'string') time = Number.isNaN(Date.parse(t)) ? null : Date.parse(t)
    const msg = o.message ?? o.msg ?? o.text ?? line
    return {
      time,
      timeText: t === undefined ? '' : String(t),
      level: LEVEL_MAP[lv] ?? pino[lv] ?? '',
      message: typeof msg === 'string' ? msg : JSON.stringify(msg),
    }
  } catch {
    return null
  }
}

const CONTINUATION = /^(\s|at |Caused by|Traceback|\.\.\. \d+ (more|common)|File "|[\w.$]+(Exception|Error)(:|$)|\}|\])/

export function parseLog(text: string): LogEntry[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  if (lines.length && lines[lines.length - 1] === '') lines.pop()
  const year = new Date().getFullYear()
  const info = lines.map((l) => {
    const json = fromJson(l)
    if (json) return { start: true, json, t: null as ReturnType<typeof findTime> }
    const t = findTime(l, year)
    return { start: !!t?.atStart, json: null, t }
  })
  const structured = info.some((x) => x.start)
  const entries: LogEntry[] = []
  lines.forEach((l, i) => {
    const x = info[i]
    const isStart = !structured || x.start || (!CONTINUATION.test(l) && !!findLevel(l) && !entries.length)
    if (!isStart && entries.length) {
      entries[entries.length - 1].more.push(l)
      return
    }
    if (x.json) {
      entries.push({ line: i + 1, ...x.json, more: [] })
      return
    }
    entries.push({ line: i + 1, time: x.t?.time ?? null, timeText: x.t?.text ?? '', level: findLevel(l), message: l, more: [] })
  })
  return entries
}

export interface LogFilter {
  levels: Set<Level>
  search: string
  regex: boolean
  onlyTraces: boolean
  from: number | null
  to: number | null
}

export function filterLog(entries: LogEntry[], f: LogFilter): { shown: LogEntry[]; error: string } {
  let test: (s: string) => boolean = () => true
  if (f.search.trim()) {
    if (f.regex) {
      try {
        const re = new RegExp(f.search, 'i')
        test = (s) => re.test(s)
      } catch (e) {
        return { shown: [], error: `Pattern error: ${e instanceof Error ? e.message : String(e)}` }
      }
    } else {
      const q = f.search.toLowerCase()
      test = (s) => s.toLowerCase().includes(q)
    }
  }
  const shown = entries.filter((e) => {
    if (!f.levels.has(e.level)) return false
    if (f.onlyTraces && e.more.length === 0) return false
    if (f.from !== null && (e.time === null || e.time < f.from)) return false
    if (f.to !== null && (e.time === null || e.time > f.to)) return false
    return test(e.message) || e.more.some(test)
  })
  return { shown, error: '' }
}

/** The message with times, IDs and numbers replaced, so the same error from different requests groups together. */
export function signature(e: LogEntry): string {
  return (e.timeText ? e.message.replace(e.timeText, '') : e.message)
    .replace(ISO, '')
    .replace(APACHE, '')
    .replace(/^[\s.,:\d]*/, '')
    .replace(LEVEL_WORD, ' ')
    .replace(/^\s*(\[[^\]]*\]\s*|\([^)]*\)\s*|-\s+)+/, '')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<id>')
    .replace(/"[^"]*"|'[^']*'/g, '"…"')
    .replace(/\b0x[0-9a-f]+\b|\b(?=[0-9a-f]*\d)[0-9a-f]{6,}\b/gi, '<hex>')
    .replace(/\d+(\.\d+)?/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
}

export function topProblems(entries: LogEntry[], limit = 10): { signature: string; count: number; level: Level; first: LogEntry }[] {
  const m = new Map<string, { signature: string; count: number; level: Level; first: LogEntry }>()
  for (const e of entries) {
    if (e.level !== 'FATAL' && e.level !== 'ERROR' && e.level !== 'WARN') continue
    const s = signature(e)
    const g = m.get(s)
    if (g) g.count++
    else m.set(s, { signature: s, count: 1, level: e.level, first: e })
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.first.line - b.first.line).slice(0, limit)
}

const H = '••••'

/** Hides bearer tokens, JWTs, and values of secret-looking keys (password=, "token": "…", api_key: …). */
export function maskSecrets(line: string): string {
  return line
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/g, `$1 ${H}`)
    .replace(/\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g, H)
    .replace(
      /(["']?)\b((?:[\w-]*?)(?:password|passwd|pwd|secret|token|api[-_]?key|apikey|authorization|cookie|session(?:id)?|credential)[\w-]*)\1(\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;&}]+)/gi,
      (_m, q: string, k: string, sep: string, v: string) => `${q}${k}${q}${sep}${v.startsWith('"') ? `"${H}"` : v.startsWith("'") ? `'${H}'` : H}`,
    )
}

export const entryText = (e: LogEntry, hide: boolean) => {
  const t = [e.message, ...e.more].join('\n')
  return hide ? t.split('\n').map(maskSecrets).join('\n') : t
}

/** "2026-12-19 08:00" or "2026-12-19T08:00:00Z" → ms. Without a zone: this computer's local time. */
export function parseWhen(text: string): number | null | 'bad' {
  const s = text.trim()
  if (!s) return null
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(:\d{2})?)?\s*(Z|[+-]\d{2}:?\d{2})?$/.exec(s)
  if (!m) return 'bad'
  const t = Date.parse(`${m[1]}T${m[2] ?? '00:00'}${m[3] ?? ':00'}${m[4] ? offset(m[4]) : ''}`)
  return Number.isNaN(t) ? 'bad' : t
}
