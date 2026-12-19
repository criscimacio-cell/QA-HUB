import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SECTIONS } from '../src/sections'
import { fakeBackend, renderApp } from './helpers'

afterEach(() => vi.unstubAllGlobals())

describe('layout and navigation', () => {
  it('shows all ten sections in the sidebar', () => {
    fakeBackend()
    renderApp()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => l.textContent?.replace(/Phase \d/, ''))).toEqual(SECTIONS.map((s) => s.label))
    expect(links).toHaveLength(10)
  })

  it('marks the current page', () => {
    fakeBackend()
    renderApp('/settings')
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page')
  })

  it.each(SECTIONS.filter((s) => s.phase))('planned page $label says which phase and has no buttons', (s) => {
    fakeBackend()
    renderApp(s.path)
    expect(screen.getByRole('heading', { level: 1, name: s.label })).toBeInTheDocument()
    expect(screen.getByText(`Planned for Phase ${s.phase}. Nothing here works yet.`)).toBeInTheDocument()
    const main = screen.getByRole('main')
    expect(within(main).queryAllByRole('button')).toHaveLength(0)
    expect(within(main).queryAllByRole('textbox')).toHaveLength(0)
  })

  it('shows a not-found page for unknown paths', () => {
    fakeBackend()
    renderApp('/nope')
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('collapses and expands the menu', async () => {
    fakeBackend()
    renderApp()
    const toggle = screen.getByRole('button', { name: 'Hide menu' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(toggle)
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show menu' })).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(screen.getByRole('button', { name: 'Show menu' }))
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
  })

  it('has a skip link to the main content', () => {
    fakeBackend()
    renderApp()
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#content')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'content')
  })

  it('applies the saved theme from the server and caches it', async () => {
    fakeBackend({ 'GET /api/v1/settings': () => [200, { theme: 'dark', ai_enabled: true, ai_model: 'm', ai_timeout_s: 60, schema_version: 1, updated_at: '' }] })
    renderApp()
    await waitFor(() => expect(document.documentElement).toHaveClass('dark'))
    expect(localStorage.getItem('qa-companion-theme')).toBe('dark')
  })
})
