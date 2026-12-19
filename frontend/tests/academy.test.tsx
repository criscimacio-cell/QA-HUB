import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeBackend, renderApp } from './helpers'

const KEY = 'manual.boundary-values'
const SUMMARY = {
  key: KEY,
  title: 'Boundary value analysis',
  level: 'beginner',
  minutes: 20,
  reviewed: false,
  prerequisites: [],
  mastered: false,
  best_score_pct: null,
  attempts: 0,
  last_attempt_at: null,
}
const LESSON = {
  ...SUMMARY,
  track: 'manual',
  reviewed_by: null,
  reviewed_on: null,
  body: '## In plain words\n\nDefects love edges.\n\n| ID | Value |\n|---|---|\n| TC-010 | 0 |\n',
  prerequisite_titles: [{ key: 'manual.scenarios-vs-cases', title: 'Test scenarios vs test cases', mastered: false }],
  terms: [{ term: 'Boundary value analysis', slug: 'bva', plain: 'Test the edges.', taglish: 'Sa hangganan.' }],
  has_quiz: true,
  previous: 'manual.scenarios-vs-cases',
  next: null,
}
const QUIZ = {
  lesson: KEY,
  pass_pct: 80,
  version: 'v1',
  questions: [
    { id: 'q1', type: 'single', prompt: 'Which value is on the lower edge?', hint: 'The smallest allowed.', choices: [{ id: 'a', text: '1' }, { id: 'b', text: '15' }] },
    { id: 'q2', type: 'true_false', prompt: 'Between is always inclusive.', hint: 'Ask.' },
    { id: 'q3', type: 'order', prompt: 'Order these.', hint: 'Small first.', choices: [{ id: 'y', text: 'Second' }, { id: 'x', text: 'First' }] },
  ],
}

afterEach(() => vi.unstubAllGlobals())

describe('Academy', () => {
  it('lists tracks and marks draft lessons', async () => {
    fakeBackend({
      'GET /api/v1/academy/tracks': () => [
        200,
        { tracks: [{ key: 'manual', number: 2, title: 'Manual testing', description: 'd', lessons: [SUMMARY] }], content_problems: [] },
      ],
    })
    renderApp('/academy')
    expect(await screen.findByRole('link', { name: 'Boundary value analysis' })).toHaveAttribute('href', `/academy/${KEY}`)
    expect(screen.getAllByText('Draft, not reviewed').length).toBeGreaterThan(0)
    expect(screen.getByText('0 of 1 mastered')).toBeInTheDocument()
  })

  it('shows the lesson with a draft banner, a rendered table and the quiz flow', async () => {
    let sent: Record<string, unknown> | null = null
    fakeBackend({
      [`GET /api/v1/academy/lessons/${KEY}`]: () => [200, LESSON],
      [`GET /api/v1/academy/lessons/${KEY}/quiz`]: () => [200, QUIZ],
      [`GET /api/v1/notes?lesson_key=${KEY}`]: () => [200, { items: [] }],
      [`POST /api/v1/academy/lessons/${KEY}/attempts`]: (_m, _p, body) => {
        sent = body as Record<string, unknown>
        return [
          201,
          {
            score_pct: 66,
            passed: false,
            pass_pct: 80,
            correct: 2,
            total: 3,
            mastered: false,
            results: [
              { id: 'q1', correct: true, your_answer: ['a'], correct_answer: ['a'], explanation: 'One is the minimum.' },
              { id: 'q2', correct: false, your_answer: [true], correct_answer: [false], explanation: 'Between is ambiguous.' },
              { id: 'q3', correct: true, your_answer: ['x', 'y'], correct_answer: ['x', 'y'], explanation: 'First then second.' },
            ],
          },
        ]
      },
    })
    renderApp(`/academy/${KEY}`)
    const user = userEvent.setup()
    expect(await screen.findByRole('heading', { level: 1, name: 'Boundary value analysis' })).toBeInTheDocument()
    expect(screen.getAllByText('Draft, not reviewed')[0]).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByText(/Taglish: Sa hangganan/)).toBeInTheDocument()

    // Checking an untouched quiz asks for an answer instead of recording a 0% attempt.
    await user.click(await screen.findByRole('button', { name: 'Check my answers' }))
    expect(await screen.findByText('Answer at least one question before checking.')).toBeInTheDocument()
    expect(sent).toBeNull()

    await user.click(await screen.findByRole('button', { name: 'Show a hint for question 1' }))
    expect(screen.getByText('Hint: The smallest allowed.')).toBeInTheDocument()
    await user.click(screen.getByLabelText('1'))
    await user.click(screen.getByLabelText('True'))
    await user.click(screen.getByRole('button', { name: 'Move "First" up' }))
    await user.click(screen.getByRole('button', { name: 'Check my answers' }))
    await waitFor(() => expect(sent).not.toBeNull())
    expect(sent!.answers).toEqual({ q1: ['a'], q2: [true], q3: ['x', 'y'] })
    expect(await screen.findByText('You scored 66% (2 of 3)')).toBeInTheDocument()
    expect(screen.getByText('Not quite')).toBeInTheDocument()
    expect(screen.getByText('Answer: False')).toBeInTheDocument()
    expect(screen.getByText('Between is ambiguous.')).toBeInTheDocument()
    expect(screen.getByText('One is the minimum.')).toBeInTheDocument() // explanation for right answers too
    expect(screen.queryByText(/wrong/i)).not.toBeInTheDocument()
  })

  it('searches the dictionary, including Taglish', async () => {
    fakeBackend({
      'GET /api/v1/dictionary': () => [200, { reviewed: false, items: [] }],
      'GET /api/v1/dictionary?q=nasira': () => [
        200,
        { reviewed: false, items: [{ term: 'Regression testing', slug: 'regression-testing', plain: 'Re-check.', taglish: 'Baka may nasira.' }] },
      ],
    })
    renderApp('/academy/dictionary')
    const user = userEvent.setup()
    expect(await screen.findByText(/owner has not reviewed these entries/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Search words'), 'nasira')
    expect(await screen.findByText('Regression testing')).toBeInTheDocument()
  })

  it('mentor shows lesson matches when AI is unavailable', async () => {
    fakeBackend({
      'GET /api/v1/academy/tracks': () => [200, { tracks: [], content_problems: [] }],
      'POST /api/v1/mentor/ask': () => [
        503,
        {
          error: { code: 'ai_unavailable', message: 'Ollama is not running.', details: [] },
          fallback: {
            source: 'lessons',
            answer: null,
            message: 'These parts of the reviewed lessons and dictionary match your question.',
            matches: [{ kind: 'lesson', lesson_key: KEY, lesson_title: 'Boundary value analysis', section: 'In plain words', text: 'Defects love edges.' }],
          },
        },
      ],
    })
    renderApp('/mentor')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Your question'), 'what are edges?')
    await user.click(screen.getByRole('button', { name: 'Ask' }))
    expect(await screen.findByText(/Ollama is not running. Showing matching lesson parts instead./)).toBeInTheDocument()
    expect(screen.getByText('Defects love edges.')).toBeInTheDocument()
  })

  it('mentor labels AI answers as not reviewed and keeps the chosen style', async () => {
    let body: Record<string, unknown> | null = null
    fakeBackend({
      'GET /api/v1/academy/tracks': () => [200, { tracks: [], content_problems: [] }],
      'POST /api/v1/mentor/ask': (_m, _p, b) => {
        body = b as Record<string, unknown>
        return [200, { source: 'ai', answer: 'Test at the edges.', unsure: false, sections: [], model: 'qwen3', matches: [], message: 'AI explanation — not reviewed. Check it against the lesson.' }]
      },
    })
    renderApp(`/mentor?lesson=${KEY}`)
    const user = userEvent.setup()
    await user.selectOptions(await screen.findByLabelText('Explanation style'), 'professional')
    await user.type(screen.getByLabelText('Your question'), 'edges?')
    await user.click(screen.getByRole('button', { name: 'Ask' }))
    expect(await screen.findByText('Test at the edges.')).toBeInTheDocument()
    expect(screen.getByText(/not reviewed/)).toBeInTheDocument()
    expect(body).toEqual({ question: 'edges?', lesson_key: KEY, style: 'professional' })
    expect(localStorage.getItem('qa-companion-mentor-style')).toBe('professional')
  })

  it('progress explains the mastery rule', async () => {
    fakeBackend({
      'GET /api/v1/progress': () => [
        200,
        {
          rule: 'A lesson is mastered when you pass its quiz with 80% or more at least once.',
          lessons_total: 16,
          lessons_mastered: 1,
          tracks: [{ key: 'manual', title: 'Manual testing', total: 1, mastered: 1, lessons: [{ ...SUMMARY, mastered: true, best_score_pct: 100, attempts: 2 }] }],
          recent_attempts: [],
        },
      ],
    })
    renderApp('/progress')
    expect(await screen.findByText(/80% or more at least once/)).toBeInTheDocument()
    expect(screen.getByText('Mastered')).toBeInTheDocument()
    expect(screen.getByText('100%')).toBeInTheDocument()
  })
})
