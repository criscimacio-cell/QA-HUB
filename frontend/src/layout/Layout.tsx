import { useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { SECTIONS } from '../sections'

const COLLAPSE_KEY = 'qa-companion-sidebar-collapsed'

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1'
  } catch {
    return false
  }
}

export default function Layout({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const mainRef = useRef<HTMLElement>(null)
  const location = useLocation()
  const firstRender = useRef(true)
  const navigate = useNavigate()
  const [query, setQuery] = useState('')

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0')
    } catch {
      /* ignore */
    }
  }, [collapsed])

  // After navigating, move focus to the page so screen-reader and keyboard users start there.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    mainRef.current?.focus()
  }, [location.pathname])

  return (
    <div className="min-h-screen">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-4 focus:py-2 focus:text-slate-900"
      >
        Skip to content
      </a>
      <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-expanded={!collapsed}
          aria-controls="sidebar"
          className="rounded border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          {collapsed ? 'Show menu' : 'Hide menu'}
        </button>
        <span className="text-lg font-semibold text-accent-700 dark:text-accent-300">QA Companion</span>
        <form
          role="search"
          className="ml-auto"
          onSubmit={(e) => {
            e.preventDefault()
            if (query.trim()) navigate(`/search?q=${encodeURIComponent(query.trim())}`)
          }}
        >
          <label htmlFor="global-search" className="sr-only">
            Search everything
          </label>
          <input
            id="global-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search…"
            className="w-48 rounded border border-slate-400 bg-white px-3 py-1 text-sm md:w-72 dark:border-slate-600 dark:bg-slate-950"
          />
        </form>
      </header>
      <div className="flex">
        <nav
          id="sidebar"
          aria-label="Main"
          hidden={collapsed}
          className="w-56 shrink-0 border-r border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
        >
          <ul className="space-y-1">
            {SECTIONS.map((s) => (
              <li key={s.path}>
                <NavLink
                  to={s.path}
                  end={s.path === '/'}
                  className={({ isActive }) =>
                    'flex items-center justify-between rounded px-3 py-2 text-sm ' +
                    (isActive
                      ? 'bg-accent-100 font-semibold text-accent-800 dark:bg-accent-800 dark:text-white'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800')
                  }
                >
                  <span>{s.label}</span>
                  {s.phase !== undefined && (
                    <span className="text-xs text-slate-600 dark:text-slate-300">Phase {s.phase}</span>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <main id="content" ref={mainRef} tabIndex={-1} className="min-w-0 flex-1 p-6 focus:outline-none">
          {children}
        </main>
      </div>
    </div>
  )
}
