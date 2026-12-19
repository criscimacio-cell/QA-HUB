import { useCallback, useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { Link, useParams } from 'react-router'
import remarkGfm from 'remark-gfm'
import Card from '../../components/Card'
import Notice from '../../components/Notice'
import StatusBadge from '../../components/StatusBadge'
import { api, ApiError, type Lesson } from '../../lib/api'
import { usePageTitle } from '../PageTitle'
import NotesPanel from './NotesPanel'
import QuizPanel from './Quiz'

export default function LessonPage() {
  const { key = '' } = useParams()
  const [lesson, setLesson] = useState<Lesson | null>(null)
  const [error, setError] = useState('')
  usePageTitle(lesson?.title ?? 'Lesson')

  const load = useCallback(() => {
    api
      .lesson(key)
      .then((l) => {
        setLesson(l)
        setError('')
      })
      .catch((e: ApiError) => setError(e.message))
  }, [key])
  useEffect(load, [load])

  if (error) {
    return (
      <div className="max-w-3xl space-y-4">
        <h1 className="text-2xl font-semibold">Lesson</h1>
        <Notice tone="error">{error}</Notice>
        <Link to="/academy" className="underline">
          Back to Academy
        </Link>
      </div>
    )
  }
  if (!lesson) return <p>Loading lesson…</p>

  const missing = lesson.prerequisite_titles.filter((p) => !p.mastered)
  return (
    <div className="max-w-3xl space-y-6">
      <p>
        <Link to="/academy" className="text-accent-700 underline dark:text-accent-300">
          ← Academy
        </Link>
      </p>
      <h1 className="text-2xl font-semibold">{lesson.title}</h1>
      <p className="flex flex-wrap items-center gap-2">
        {lesson.level} · about {lesson.minutes} minutes
        {lesson.mastered && <StatusBadge tone="good">Mastered</StatusBadge>}
      </p>
      {!lesson.reviewed && (
        <Notice tone="warn" title="Draft, not reviewed">
          The owner has not reviewed this lesson yet. It may contain mistakes. Check anything important with your team.
        </Notice>
      )}
      {missing.length > 0 && (
        <Notice tone="info" title="Before this lesson">
          <p>
            It builds on:{' '}
            {missing.map((p, i) => (
              <span key={p.key}>
                {i > 0 && ', '}
                <Link to={`/academy/${p.key}`} className="underline">
                  {p.title}
                </Link>
              </span>
            ))}
            . You can still read it now.
          </p>
        </Notice>
      )}
      <article className="lesson-body">
        <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml>
          {lesson.body}
        </ReactMarkdown>
      </article>
      {lesson.terms.length > 0 && (
        <Card title="Words in this lesson">
          <dl className="space-y-2">
            {lesson.terms.map((t) => (
              <div key={t.slug}>
                <dt className="font-medium">{t.term}</dt>
                <dd>{t.plain}</dd>
                <dd className="text-sm text-slate-700 dark:text-slate-200">
                  <span lang="fil">Taglish: {t.taglish}</span>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-sm">
            <Link to="/academy/dictionary" className="underline">
              All dictionary words
            </Link>
          </p>
        </Card>
      )}
      {lesson.has_quiz && (
        <Card title="Quiz">
          <p className="mb-4">Pass with 80% or more to master this lesson. Hints are there if you need them.</p>
          <QuizPanel lessonKey={lesson.key} onFinished={() => load()} />
        </Card>
      )}
      <Card title="My notes">
        <NotesPanel lessonKey={lesson.key} />
      </Card>
      <p>
        <Link to={`/mentor?lesson=${encodeURIComponent(lesson.key)}`} className="text-accent-700 underline dark:text-accent-300">
          Ask the mentor about this lesson
        </Link>
      </p>
      <nav aria-label="Lesson navigation" className="flex justify-between gap-4">
        {lesson.previous ? (
          <Link to={`/academy/${lesson.previous}`} className="underline">
            ← Previous lesson
          </Link>
        ) : (
          <span />
        )}
        {lesson.next && (
          <Link to={`/academy/${lesson.next}`} className="underline">
            Next lesson →
          </Link>
        )}
      </nav>
    </div>
  )
}
