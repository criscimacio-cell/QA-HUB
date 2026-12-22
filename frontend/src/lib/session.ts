// Test session timer: a time-boxed exploratory session with a charter and tagged notes, written up as a report.

export const TAGS = [
  { value: 'bug', label: 'Bug', prefix: ['b', 'bug'] },
  { value: 'question', label: 'Question', prefix: ['q', '?'] },
  { value: 'idea', label: 'Idea', prefix: ['i', 'idea'] },
  { value: 'blocked', label: 'Blocked', prefix: ['x', 'blocked'] },
  { value: 'note', label: 'Note', prefix: ['n', 'note'] },
] as const
export type Tag = (typeof TAGS)[number]['value']

export interface Note {
  id: string
  /** Session time (running time, pauses excluded) when written, in ms. */
  at: number
  wall: string
  tag: Tag
  text: string
}

export interface Session {
  charter: string
  area: string
  build: string
  minutes: number
  startedAt: number | null
  runningSince: number | null
  elapsedMs: number
  endedAt: number | null
  notes: Note[]
}

export const newSession = (): Session => ({
  charter: '',
  area: '',
  build: '',
  minutes: 60,
  startedAt: null,
  runningSince: null,
  elapsedMs: 0,
  endedAt: null,
  notes: [],
})

export const elapsed = (s: Session, now: number) => s.elapsedMs + (s.runningSince !== null ? now - s.runningSince : 0)

export function start(s: Session, now: number): Session {
  if (s.endedAt !== null || s.runningSince !== null) return s
  return { ...s, startedAt: s.startedAt ?? now, runningSince: now }
}

export function pause(s: Session, now: number): Session {
  if (s.runningSince === null) return s
  return { ...s, elapsedMs: elapsed(s, now), runningSince: null }
}

export function end(s: Session, now: number): Session {
  const p = pause(s, now)
  return { ...p, endedAt: now, startedAt: p.startedAt ?? now }
}

/** "b: text" → bug, "q: text" or "? text" → question, "i:" idea, "x:" blocked, "n:" note. Otherwise the chosen tag. */
export function quickTag(text: string, fallback: Tag): { tag: Tag; text: string } {
  const m = /^\s*(\?|[a-z]+)\s*:?\s+/i.exec(text)
  if (m) {
    const word = m[1].toLowerCase()
    const hit = TAGS.find((t) => (t.prefix as readonly string[]).includes(word))
    if (hit && (m[0].includes(':') || word === '?')) return { tag: hit.value, text: text.slice(m[0].length).trim() }
  }
  return { tag: fallback, text: text.trim() }
}

export function addNote(s: Session, raw: string, fallback: Tag, now: number, id: string): Session {
  const { tag, text } = quickTag(raw, fallback)
  if (!text) return s
  return { ...s, notes: [...s.notes, { id, at: elapsed(s, now), wall: new Date(now).toISOString(), tag, text }] }
}

export function clock(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const sec = t % 60
  const mm = String(m).padStart(h ? 2 : 1, '0')
  return `${h ? h + ':' : ''}${mm}:${String(sec).padStart(2, '0')}`
}

const label = (t: Tag) => TAGS.find((x) => x.value === t)!.label
const local = (ms: number) => {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export type ReportFormat = 'markdown' | 'wiki' | 'plain'

/** The session written up. Groups notes by tag in the order Bug, Blocked, Question, Idea, Note. */
export function report(s: Session, now: number, f: ReportFormat): string {
  const used = elapsed(s, now)
  const order: Tag[] = ['bug', 'blocked', 'question', 'idea', 'note']
  const h = (t: string) => (f === 'markdown' ? `## ${t}` : f === 'wiki' ? `h3. ${t}` : `${t.toUpperCase()}`)
  const bold = (t: string) => (f === 'markdown' ? `**${t}**` : f === 'wiki' ? `*${t}*` : t)
  const bullet = f === 'wiki' ? '* ' : '- '
  const counts = order.map((t) => [t, s.notes.filter((n) => n.tag === t).length] as const).filter(([, n]) => n > 0)
  const lines = [
    f === 'markdown' ? `# Test session: ${s.charter || '(no charter)'}` : f === 'wiki' ? `h2. Test session: ${s.charter || '(no charter)'}` : `TEST SESSION: ${s.charter || '(no charter)'}`,
    '',
    `${bold('Area')}: ${s.area || '—'}`,
    `${bold('Build / environment')}: ${s.build || '—'}`,
    `${bold('Started')}: ${s.startedAt ? local(s.startedAt) : 'not started'}${s.endedAt ? ` · ${bold('Ended')}: ${local(s.endedAt)}` : ''}`,
    `${bold('Time spent')}: ${clock(used)} of ${s.minutes} min planned${used > s.minutes * 60_000 ? ` (${Math.round(used / 60_000 - s.minutes)} min over)` : ''}`,
    `${bold('Notes')}: ${counts.map(([t, n]) => `${n} ${label(t).toLowerCase()}${n === 1 ? '' : 's'}`).join(', ') || 'none'}`,
  ]
  for (const t of order) {
    const ns = s.notes.filter((n) => n.tag === t)
    if (!ns.length) continue
    lines.push('', h(label(t) + (ns.length === 1 ? '' : 's')))
    for (const n of ns) lines.push(`${bullet}[${clock(n.at)}] ${n.text}`)
  }
  return lines.join('\n')
}
