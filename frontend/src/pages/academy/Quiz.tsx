import { useEffect, useState } from 'react'
import Button from '../../components/Button'
import Notice from '../../components/Notice'
import { api, ApiError, type Answer, type AttemptResult, type Question, type Quiz, type ReviewOutcome } from '../../lib/api'
import { formatDay } from '../../lib/format'
import Loading from '../../components/Loading'

/** Quiz with hints before answers and an explanation for every answer. Graded on the server. */
export default function QuizPanel({ lessonKey, onFinished }: { lessonKey: string; onFinished: (r: AttemptResult) => void }) {
  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [result, setResult] = useState<AttemptResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setQuiz(null)
    setAnswers({})
    setResult(null)
    api
      .quiz(lessonKey)
      .then((q) => {
        setQuiz(q)
        // Order questions start in the shown order, so an untouched one is still an answer.
        const start: Record<string, Answer> = {}
        for (const x of q.questions) if (x.type === 'order') start[x.id] = x.choices!.map((c) => c.id)
        setAnswers(start)
      })
      .catch((e: ApiError) => setError(e.message))
  }, [lessonKey])

  async function submit() {
    if (!quiz) return
    const answeredChoice = quiz.questions.some((q) => q.type !== 'order' && answers[q.id]?.length)
    if (quiz.questions.some((q) => q.type !== 'order') && !answeredChoice) {
      setError('Answer at least one question before checking.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const r = await api.submitQuiz(lessonKey, answers)
      setResult(r)
      onFinished(r)
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setBusy(false)
    }
  }

  function retry() {
    setResult(null)
    const start: Record<string, Answer> = {}
    for (const x of quiz?.questions ?? []) if (x.type === 'order') start[x.id] = x.choices!.map((c) => c.id)
    setAnswers(start)
  }

  if (error && !quiz) return <Notice tone="error">{error}</Notice>
  if (!quiz) return <Loading label="Loading quiz…" lines={4} />
  const unanswered = quiz.questions.filter((q) => !(answers[q.id]?.length)).length

  return (
    <div className="space-y-6">
      {quiz.questions.map((q, i) => (
        <QuestionView
          key={q.id}
          n={i + 1}
          q={q}
          value={answers[q.id] ?? []}
          onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))}
          result={result?.results.find((r) => r.id === q.id)}
        />
      ))}
      {error && <Notice tone="error">{error}</Notice>}
      {!result ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void submit()} loading={busy}>
            {busy ? 'Checking…' : 'Check my answers'}
          </Button>
          {unanswered > 0 && <span className="text-sm">{unanswered} question(s) not answered yet; they count as not correct.</span>}
        </div>
      ) : (
        <div role="status" className="space-y-3">
          <Notice tone={result.passed ? 'good' : 'info'} title={`You scored ${result.score_pct}% (${result.correct} of ${result.total})`}>
            {result.passed ? (
              <p>Passed. This lesson is now mastered.</p>
            ) : (
              <p>
                Not passed yet: {result.pass_pct}% is needed. Read the explanations above, then try again
                {result.mastered ? ' — you already mastered this lesson earlier, so this does not change that.' : '.'}
              </p>
            )}
            {result.review && <ReviewLine review={result.review} />}
          </Notice>
          <Button variant="secondary" onClick={retry}>
            Try the quiz again
          </Button>
        </div>
      )}
    </div>
  )
}

function QuestionView({
  n,
  q,
  value,
  onChange,
  result,
}: {
  n: number
  q: Question
  value: Answer
  onChange: (v: Answer) => void
  result?: AttemptResult['results'][number]
}) {
  const [showHint, setShowHint] = useState(false)
  const locked = !!result
  const name = `q-${q.id}`
  const choiceText = (id: string | boolean) =>
    typeof id === 'boolean' ? (id ? 'True' : 'False') : (q.choices?.find((c) => c.id === id)?.text ?? id)

  return (
    <fieldset className="rounded border border-slate-300 p-4 dark:border-slate-700">
      <legend className="px-1 font-medium">
        Question {n}
        {q.type === 'multi' ? ' (select all that apply)' : q.type === 'order' ? ' (put in order)' : ''}
      </legend>
      <p className="mb-3">{q.prompt}</p>
      {q.type === 'single' &&
        q.choices!.map((c) => (
          <label key={c.id} className="flex items-center gap-2 py-1">
            <input type="radio" name={name} checked={value[0] === c.id} disabled={locked} onChange={() => onChange([c.id])} />
            {c.text}
          </label>
        ))}
      {q.type === 'multi' &&
        q.choices!.map((c) => (
          <label key={c.id} className="flex items-center gap-2 py-1">
            <input
              type="checkbox"
              checked={value.includes(c.id)}
              disabled={locked}
              onChange={(e) => onChange(e.target.checked ? [...value, c.id] : value.filter((v) => v !== c.id))}
            />
            {c.text}
          </label>
        ))}
      {q.type === 'true_false' &&
        [true, false].map((b) => (
          <label key={String(b)} className="flex items-center gap-2 py-1">
            <input type="radio" name={name} checked={value[0] === b} disabled={locked} onChange={() => onChange([b])} />
            {b ? 'True' : 'False'}
          </label>
        ))}
      {q.type === 'order' && (
        <ol className="space-y-2">
          {(value as string[]).map((id, i) => (
            <li key={id} className="flex flex-wrap items-center gap-2">
              <span className="w-6 text-right">{i + 1}.</span>
              <span className="flex-1">{choiceText(id)}</span>
              <Button
                variant="secondary"
                disabled={locked || i === 0}
                aria-label={`Move "${choiceText(id)}" up`}
                onClick={() => {
                  const v = [...value]
                  ;[v[i - 1], v[i]] = [v[i], v[i - 1]]
                  onChange(v)
                }}
              >
                Up
              </Button>
              <Button
                variant="secondary"
                disabled={locked || i === value.length - 1}
                aria-label={`Move "${choiceText(id)}" down`}
                onClick={() => {
                  const v = [...value]
                  ;[v[i + 1], v[i]] = [v[i], v[i + 1]]
                  onChange(v)
                }}
              >
                Down
              </Button>
            </li>
          ))}
        </ol>
      )}
      {!locked && (
        <div className="mt-2">
          <button
            type="button"
            className="text-sm text-accent-700 underline dark:text-accent-300"
            aria-expanded={showHint}
            aria-label={`${showHint ? 'Hide' : 'Show'} a hint for question ${n}`}
            onClick={() => setShowHint((s) => !s)}
          >
            {showHint ? 'Hide hint' : 'Show a hint'}
          </button>
          {showHint && <p className="mt-1 text-sm">Hint: {q.hint}</p>}
        </div>
      )}
      {result && (
        <div className="mt-3">
          <Notice tone={result.correct ? 'good' : 'warn'} title={result.correct ? 'Correct' : 'Not quite'}>
            {!result.correct && <p>Answer: {result.correct_answer.map(choiceText).join(q.type === 'order' ? ' → ' : ', ')}</p>}
            <p>{result.explanation}</p>
          </Notice>
        </div>
      )}
    </fieldset>
  )
}

/** What the attempt did to the spaced-review schedule. Mastery is never removed (Q-09). */
function ReviewLine({ review }: { review: ReviewOutcome }) {
  const next = formatDay(review.next_due_on)
  if (review.scheduled) return <p>First review: {next}. A short re-quiz then helps you keep it.</p>
  if (!review.counted) return <p>Practice attempt: your next review stays on {next}.</p>
  if (review.result === 'passed') return <p>Review done. Next review: {next}.</p>
  return <p>Review missed. It comes back on {next}; your mastery is kept.</p>
}
