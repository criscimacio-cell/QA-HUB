import { useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import TopProgress from '../components/TopProgress'
import { SECTIONS } from '../sections'

const COLLAPSE_KEY = 'qa-companion-sidebar-collapsed'

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1'
  } catch {
    return false
  }
}

const WIDE_QUERY = '(min-width: 768px)'

// Wide screens keep the menu beside the page (hide/show is remembered). Narrow screens (phones, a
// window snapped to half a small screen) show it over the page only when asked, so the page keeps
// the full width.
function useWide(): boolean {
  const [wide, setWide] = useState(() => (typeof window.matchMedia === 'function' ? window.matchMedia(WIDE_QUERY).matches : true))
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia(WIDE_QUERY)
    const on = () => setWide(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return wide
}

export default function Layout({ children }: { children: ReactNode }) {
  const [collapsedWide, setCollapsedWide] = useState(readCollapsed)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const wide = useWide()
  const collapsed = wide ? collapsedWide : !drawerOpen
  const toggleMenu = () => (wide ? setCollapsedWide((c) => !c) : setDrawerOpen((o) => !o))
  const mainRef = useRef<HTMLElement>(null)
  const location = useLocation()
  const firstRender = useRef(true)
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsedWide ? '1' : '0')
    } catch {
      /* ignore */
    }
  }, [collapsedWide])

  // The narrow-screen menu closes after choosing a page, and with Escape.
  useEffect(() => setDrawerOpen(false), [location.pathname, wide])
  useEffect(() => {
    if (!drawerOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawerOpen])

  // After navigating, move focus to the page so screen-reader and keyboard users start there.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    mainRef.current?.focus()
  }, [location.pathname])

  // "/" focuses the search box, as in most work tools (not while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      e.preventDefault()
      searchRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="min-h-screen">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-4 focus:py-2 focus:text-slate-900"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-sm supports-[backdrop-filter]:bg-white/80 dark:border-slate-800 dark:bg-slate-900/90 dark:supports-[backdrop-filter]:bg-slate-900/80">
        <TopProgress />
        <button
          type="button"
          onClick={toggleMenu}
          aria-expanded={!collapsed}
          aria-controls="sidebar"
          className="shrink-0 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {collapsed ? 'Show menu' : 'Hide menu'}
        </button>
        <NavLink to="/" className="flex shrink-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="grid h-7 w-7 place-items-center rounded-[5px] bg-slate-900 font-mono text-[0.6875rem] font-medium tracking-tight text-slate-50 dark:bg-slate-100 dark:text-slate-900"
          >
            QA
          </span>
          <span className="sr-only font-serif text-[1.125rem] font-semibold sm:not-sr-only tracking-[-0.01em] text-slate-900 dark:text-slate-50">
            QA Companion
          </span>
        </NavLink>
        <form
          role="search"
          className="relative ml-auto min-w-0 flex-1 md:flex-none"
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
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tickets, notes, lessons…"
            aria-describedby="global-search-hint"
            className="w-full rounded-md border border-slate-300 bg-slate-50 py-1.5 pr-9 pl-3 text-sm placeholder:text-slate-500 md:w-80 xl:w-96 dark:border-slate-700 dark:bg-slate-950 dark:placeholder:text-slate-400"
          />
          <kbd
            id="global-search-hint"
            aria-label="Press slash to search"
            className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-slate-300 px-1.5 text-[0.6875rem] leading-4 text-slate-600 dark:border-slate-700 dark:text-slate-300"
          >
            /
          </kbd>
        </form>
      </header>
      <div className="flex">
        {!wide && drawerOpen && (
          <div aria-hidden="true" className="fixed inset-0 top-14 z-30 animate-[qa-fade_200ms_ease-out_both] bg-slate-900/30" onClick={() => setDrawerOpen(false)} />
        )}
        <nav
          id="sidebar"
          aria-label="Main"
          hidden={collapsed}
          className={
            (wide ? 'sticky' : 'fixed left-0 z-40 animate-[qa-drawer_220ms_var(--ease-out-quart)_both] shadow-lg') +
            ' top-14 h-[calc(100dvh-3.5rem)] w-60 shrink-0 overflow-y-auto border-r border-slate-200 bg-slate-50 px-3 py-5 dark:border-slate-800 dark:bg-slate-950'
          }
        >
          <ul>
            {SECTIONS.map((s, i) => {
              const startsGroup = s.group && s.group !== SECTIONS[i - 1]?.group
              const endsGroups = !s.group && i > 0 && SECTIONS[i - 1]?.group
              return (
                <li key={s.path} className={endsGroups ? 'mt-6 border-t border-slate-200 pt-4 dark:border-slate-800' : ''}>
                  {startsGroup && (
                    <p
                      aria-hidden="true"
                      className="mt-6 mb-1.5 px-3 text-[0.6875rem] font-medium tracking-[0.08em] text-slate-600 uppercase dark:text-slate-300"
                    >
                      {s.group}
                    </p>
                  )}
                  <NavLink
                    to={s.path}
                    end={s.path === '/'}
                    className={({ isActive }) =>
                      'relative flex items-center justify-between rounded-md px-3 py-1.5 text-sm transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.98] ' +
                      (isActive
                        ? 'bg-white font-medium text-slate-900 shadow-[inset_2px_0_0_var(--color-accent-700)] ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-50 dark:shadow-[inset_2px_0_0_var(--color-accent-300)] dark:ring-slate-800'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-slate-50')
                    }
                  >
                    <span>{s.label}</span>
                    {s.phase !== undefined && (
                      <span className="text-xs text-slate-600 dark:text-slate-300">Phase {s.phase}</span>
                    )}
                  </NavLink>
                </li>
              )
            })}
          </ul>
        </nav>
        <main id="content" ref={mainRef} tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
          <div key={location.pathname} className="mx-auto w-full max-w-[112rem] animate-enter px-4 py-6 sm:px-6 md:px-8 md:py-8 xl:px-10">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
