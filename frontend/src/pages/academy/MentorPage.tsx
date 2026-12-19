import { useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { Link, useSearchParams } from 'react-router'
import remarkGfm from 'remark-gfm'
import Button from '../../components/Button'
import Card from '../../components/Card'
import { SelectField, TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { api, ApiError, type MentorAnswer, type Track } from '../../lib/api'
import { useSettings } from '../../lib/settings'
import { usePageTitle } from '../PageTitle'

const STYLE_KEY = 'qa-companion-mentor-style'
type Style = 'beginner' | 'professional'

function readStyle(): Style {
  try {
    return localStorage.getItem(STYLE_KEY) === 'professional' ? 'professional' : 'beginner'
  } catch {
    return 'beginner'
  }
}

export default function MentorPage() {
  usePageTitle('Mentor')
  const { settings } = useSettings()
  const [params] = useSearchParams()
  const [tracks, setTracks] = useState<Track[]>([])
  const [lessonKey, setLessonKey] = useState(params.get('lesson') ?? '')
  const [style, setStyle] = useState<Style>(readStyle)
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState<MentorAnswer | null>(null)
  const [aiError, setAiError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api
      .tracks()
      .then((r) => setTracks(r.tracks))
      .catch(() => setTracks([]))
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(STYLE_KEY, style)
    } catch {
      /* ignore */
    }
  }, [style])

  async function ask() {
    if (!question.trim()) {
      setError('Type a question first.')
      return
    }
    setBusy(true)
    setError('')
    setAiError('')
    setAnswer(null)
    try {
      setAnswer(await api.askMentor(question, lessonKey || null, style))
    } catch (e) {
      const err = e as ApiError
      const fb = (err.body as { fallback?: MentorAnswer } | null)?.fallback
      if (fb) {
        setAnswer(fb)
        setAiError(err.message)
      } else setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const options = [
    { value: '', label: 'Any lesson' },
    ...tracks.flatMap((t) => t.lessons.map((l) => ({ value: l.key, label: `${t.title}: ${l.title}` }))),
  ]

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">Mentor</h1>
      <p>
        Ask about a lesson. The local AI answers only from the lessons and dictionary. Without AI, you get the matching
        parts of the lessons instead.
      </p>
      <Card title="Ask a question">
        <div className="space-y-4">
          <SelectField label="Lesson" value={lessonKey} onChange={setLessonKey} options={options} />
          <SelectField
            label="Explanation style"
            value={style}
            onChange={(v) => setStyle(v as Style)}
            options={[
              { value: 'beginner', label: 'Beginner: simple words and an everyday example' },
              { value: 'professional', label: 'Professional: concise, correct terms' },
            ]}
          />
          <TextField label="Your question" value={question} onChange={setQuestion} multiline rows={3} />
          <Button onClick={() => void ask()} disabled={busy}>
            {busy ? 'Thinking… (up to a minute)' : settings?.ai_enabled ? 'Ask' : 'Search the lessons'}
          </Button>
          {error && <Notice tone="error">{error}</Notice>}
        </div>
      </Card>
      <div role="status" aria-live="polite" className="space-y-4">
        {aiError && (
          <Notice tone="warn" title="AI not available">
            {aiError} Showing matching lesson parts instead.
          </Notice>
        )}
        {answer && answer.source === 'ai' && answer.answer && (
          <Card title="Mentor answer">
            <Notice tone="warn">{answer.message}</Notice>
            {answer.unsure && <p className="mt-2">The mentor was not sure the lessons answer this. Ask your team.</p>}
            <div className="lesson-body">
              <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml>
                {answer.answer}
              </ReactMarkdown>
            </div>
            <p className="text-sm">Model {answer.model}</p>
          </Card>
        )}
        {answer && (answer.source !== 'ai' || answer.matches.length > 0) && (
          <Card title={answer.source === 'ai' ? 'Where to read more' : 'From the lessons'}>
            {answer.source !== 'ai' && <p className="mb-3">{answer.message}</p>}
            <ul className="space-y-3">
              {answer.matches.map((m, i) => (
                <li key={i} className="rounded border border-slate-300 p-3 dark:border-slate-700">
                  <p className="font-medium">
                    {m.lesson_key && m.kind === 'lesson' ? (
                      <Link to={`/academy/${m.lesson_key}`} className="underline">
                        {m.lesson_title}
                      </Link>
                    ) : (
                      m.lesson_title
                    )}{' '}
                    — {m.section}
                  </p>
                  <div className="lesson-body text-sm">
                    <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml>
                      {m.text}
                    </ReactMarkdown>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  )
}
