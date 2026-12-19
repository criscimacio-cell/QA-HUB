import type { Theme } from '../lib/api'

export const THEME_CACHE_KEY = 'qa-companion-theme'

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
