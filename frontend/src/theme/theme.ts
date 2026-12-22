import type { Accent, Theme } from '../lib/api'

export const THEME_CACHE_KEY = 'qa-companion-theme'
export const ACCENT_CACHE_KEY = 'qa-companion-accent'

export function prefersDark(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches
}

/** Apply a theme to <html> and cache it so theme-init.js can apply it before the next paint. */
export function applyTheme(theme: Theme): void {
  const dark = theme === 'dark' || (theme === 'system' && prefersDark())
  document.documentElement.classList.toggle('dark', dark)
  try {
    localStorage.setItem(THEME_CACHE_KEY, theme)
  } catch {
    // Storage can be blocked; the theme still applies for this page.
  }
}

/** While the theme is "system", follow OS changes. Returns an unsubscribe function. */
export function followSystemTheme(getTheme: () => Theme): () => void {
  if (typeof window.matchMedia !== 'function') return () => {}
  const query = window.matchMedia('(prefers-color-scheme: dark)')
  const listener = () => {
    if (getTheme() === 'system') applyTheme('system')
  }
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}

/** Apply an accent to <html> (crimson needs no attribute: it is the default) and cache it for theme-init.js. */
export function applyAccent(accent: Accent): void {
  if (accent === 'crimson') delete document.documentElement.dataset.accent
  else document.documentElement.dataset.accent = accent
  try {
    localStorage.setItem(ACCENT_CACHE_KEY, accent)
  } catch {
    // Storage can be blocked; the accent still applies for this page.
  }
}
