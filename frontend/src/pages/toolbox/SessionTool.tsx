// Test session timer: charter, time box, tagged notes, report. The running session is kept in this browser.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import Button from '../../components/Button'
import { SelectField, TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { api, ApiError } from '../../lib/api'
import { addNote, clock, elapsed, end, newSession, pause, report, start, TAGS, type ReportFormat, type Session, type Tag } from '../../lib/session'
import { downloadBlob } from '../../lib/toolsPro'
import { Choice, CopyButton } from './kit'

const KEY = 'qa-companion.test-session.v1'

function load(): Session {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (v && typeof v === 'object' && Array.isArray(v.notes)) return { ...newSession(), ...v }
  } catch {
    // start fresh
  }
  return newSession()
}

const TAG_STYLE: Record<Tag, string> = {
  bug: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-100',
  blocked: 'bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100',
  question: 'bg-sky-100 text-sky-950 dark:bg-sky-950 dark:text-sky-100',
  idea: 'bg-accent-100 text-accent-800 dark:bg-accent-800/40 dark:text-accent-100',
  note: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100',
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-slate-200 pt-4 first:border-t-0 first:pt-0 dark:border-slate-800">
      <h3 className="font-semibold">{title}</h3>
      {children}
    </section>
  )
}

export default function SessionTool() {
  const [s, setS] = useState<Session>(load)
  const [now, setNow] = useState(() => Date.now())
  const [note, setNote] = useState('')
  const [tag, setTag] = useState<Tag>('note')
  const [format, setFormat] = useState<ReportFormat>('markdown')
  const [saved, setSaved] = useState('')
  const [saveError, setSaveError] = useState('')
  const noteRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(s))
  }, [s])
  useEffect(() => {
    if (s.runningSince === null) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [s.runningSince])

  const used = elapsed(s, now)
  const planned = s.minutes * 60_000
  const over = used > planned
  const running = s.runningSince !== null
  const ended = s.endedAt !== null
  const started = s.startedAt !== null
  const text = report(s, now, format)

  const add = () => {
    const t = Date.now()
    setNow(t)
    setS((x) => addNote(x, note, tag, t, crypto.randomUUID()))
    setNote('')
    noteRef.current?.focus()
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-700 dark:text-slate-300">
        Exploratory testing in a time box: write what you will explore, start the timer, and jot down bugs, questions and ideas as you go. The session is kept in this
        browser until you start a new one.
      </p>

      <Section title="Charter">
        <TextField
          label="Mission"
          value={s.charter}
          onChange={(charter) => setS({ ...s, charter })}
          placeholder="Explore claim submission with expired plans to discover how eligibility errors are shown"
          help="Explore (area) with (resources or data) to discover (information)."
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Area or module" value={s.area} onChange={(area) => setS({ ...s, area })} />
          <TextField label="Build / environment" value={s.build} onChange={(build) => setS({ ...s, build })} placeholder="UAT 2.4.1" />
          <SelectField
            label="Time box"
            value={String(s.minutes)}
            onChange={(v) => setS({ ...s, minutes: Number(v) })}
            options={[15, 30, 45, 60, 90, 120].map((m) => ({ value: String(m), label: `${m} minutes` }))}
          />
        </div>
      </Section>

      <Section title="Timer">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <p className="font-mono text-4xl font-semibold tabular-nums" aria-label="Time spent">
              {clock(used)}
            </p>
            <p className={'text-sm ' + (over ? 'font-medium text-red-700 dark:text-red-300' : 'text-slate-600 dark:text-slate-300')}>
              {over ? `${clock(used - planned)} over the ${s.minutes}-minute time box` : `${clock(planned - used)} left of ${s.minutes} minutes`}
              {!running && started && !ended && ' · paused'}
              {ended && ' · ended'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!ended && !running && <Button onClick={() => setS(start(s, Date.now()))}>{started ? 'Resume' : 'Start'}</Button>}
            {running && (
              <Button variant="secondary" onClick={() => setS(pause(s, Date.now()))}>
                Pause
              </Button>
            )}
            {started && !ended && (
              <Button variant="secondary" onClick={() => setS(end(s, Date.now()))}>
                End session
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={() => {
                if (s.notes.length && !window.confirm('Start a new session? The current notes will be cleared from this page.')) return
                setS({ ...newSession(), area: s.area, build: s.build, minutes: s.minutes })
                setSaved('')
                setSaveError('')
              }}
            >
              New session
            </Button>
          </div>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" aria-hidden="true">
          <div className={'h-full ' + (over ? 'bg-red-600' : 'bg-accent-600')} style={{ width: `${Math.min(100, (used / planned) * 100)}%` }} />
        </div>
        {over && running && <Notice tone="warn">The time box is up. Wrap up, or decide to extend on purpose and note why.</Notice>}
      </Section>

      <Section title="Notes">
        <Choice legend="Tag" value={tag} onChange={setTag} options={TAGS.map((t) => ({ value: t.value, label: t.label }))} />
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            add()
          }}
        >
          <div className="min-w-0 flex-1">
            <label htmlFor="session-note" className="block text-sm font-medium">
              Note
            </label>
            <input
              id="session-note"
              ref={noteRef}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              aria-describedby="session-note-help"
              className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <Button type="submit" disabled={!note.trim()}>
            Add note
          </Button>
        </form>
        <p id="session-note-help" className="text-sm text-slate-600 dark:text-slate-300">
          Press Enter to add. Start with <span className="font-mono">b:</span> bug, <span className="font-mono">q:</span> question, <span className="font-mono">i:</span> idea,{' '}
          <span className="font-mono">x:</span> blocked to tag without the mouse. Notes can be added while paused too.
        </p>
        {s.notes.length === 0 ? (
          <p className="text-sm">No notes yet.</p>
        ) : (
          <ol className="space-y-1" aria-label="Session notes">
            {s.notes.map((n) => (
              <li key={n.id} className="flex items-start gap-2 border-t border-slate-200 py-1 text-sm dark:border-slate-800">
                <span className="w-14 shrink-0 font-mono text-slate-600 tabular-nums dark:text-slate-300">{clock(n.at)}</span>
                <span className={'w-20 shrink-0 rounded px-1 text-center text-xs font-semibold ' + TAG_STYLE[n.tag]}>{TAGS.find((t) => t.value === n.tag)!.label}</span>
                <span className="min-w-0 flex-1 break-words">{n.text}</span>
                <button type="button" className="text-xs underline" aria-label={`Delete note: ${n.text}`} onClick={() => setS({ ...s, notes: s.notes.filter((x) => x.id !== n.id) })}>
                  Delete
                </button>
              </li>
            ))}
          </ol>
        )}
      </Section>

      <Section title="Report">
        <Choice
          legend="Format"
          value={format}
          onChange={setFormat}
          options={[
            { value: 'markdown', label: 'Markdown' },
            { value: 'wiki', label: 'Jira wiki' },
            { value: 'plain', label: 'Plain text' },
          ]}
        />
        <pre className="max-h-96 overflow-auto rounded bg-slate-100 p-3 text-sm whitespace-pre-wrap dark:bg-slate-950" aria-label="Session report" tabIndex={0}>
          {text}
        </pre>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={text} label="Copy report" />
          <Button variant="secondary" className="px-2 py-1" onClick={() => downloadBlob('test-session.md', report(s, now, 'markdown') + '\n', 'text/markdown')}>
            Download .md
          </Button>
          <Button
            variant="secondary"
            className="px-2 py-1"
            disabled={!s.notes.length}
            onClick={async () => {
              setSaveError('')
              try {
                const day = new Date(s.startedAt ?? now).toISOString().slice(0, 10)
                const title = `Test session ${day}: ${(s.charter || s.area || 'exploratory').slice(0, 80)}`
                const body = report(s, now, 'markdown')
                // Same check as a new Knowledge note: warn before saving what looks like patient data or a secret.
                const { matches } = await api.scanSensitive({ title, body }).catch(() => ({ matches: [] }))
                if (matches.length && !window.confirm(`This looks like it contains ${matches.map((m) => m.label).join(', ')}. Save anyway?`)) return
                await api.createKnowledge({ title, body, kind: 'other', module: s.area.slice(0, 60) })
                setSaved('Saved to Knowledge.')
              } catch (e) {
                setSaveError(e instanceof ApiError ? e.message : 'Could not save.')
              }
            }}
          >
            Save to Knowledge
          </Button>
        </div>
        {saved && <Notice tone="good">{saved}</Notice>}
        {saveError && <Notice tone="error">{saveError}</Notice>}
      </Section>
    </div>
  )
}
