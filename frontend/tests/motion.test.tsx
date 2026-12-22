import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Button from '../src/components/Button'
import Loading from '../src/components/Loading'
import TopProgress from '../src/components/TopProgress'
import { api } from '../src/lib/api'

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('loading states', () => {
  it('a loading button keeps its words, shows a spinner and cannot be pressed again', () => {
    const { rerender } = render(<Button loading>Saving…</Button>)
    const b = screen.getByRole('button', { name: 'Saving…' })
    expect(b).toBeDisabled()
    expect(b).toHaveAttribute('aria-busy', 'true')
    expect(b.querySelector('svg')).not.toBeNull()
    rerender(<Button>Save</Button>)
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Save' })).not.toHaveAttribute('aria-busy')
    expect(screen.getByRole('button', { name: 'Save' }).querySelector('svg')).toBeNull()
  })

  it('the page loader says what is loading in words', () => {
    render(<Loading label="Loading ticket…" />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading ticket…')
  })

  it('the top bar appears only for requests slower than 250 ms', async () => {
    vi.useFakeTimers()
    let finish: (r: Response) => void = () => {}
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise<Response>((r) => (finish = r)))
    render(<TopProgress />)
    const bar = screen.getByTestId('top-progress')
    let p: Promise<unknown> = Promise.resolve()
    act(() => {
      p = api.health().catch(() => null)
    })
    act(() => vi.advanceTimersByTime(200))
    expect(bar).not.toHaveAttribute('data-active')
    act(() => vi.advanceTimersByTime(100))
    expect(bar).toHaveAttribute('data-active', 'true')
    await act(async () => {
      finish(new Response('{"status":"ok"}', { status: 200 }))
      await p
    })
    expect(bar).not.toHaveAttribute('data-active')
  })
})
