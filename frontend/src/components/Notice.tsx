import type { ReactNode } from 'react'

type Tone = 'info' | 'warn' | 'error' | 'good'

// A coloured rule on the left and a faint tint; the words carry the meaning, not the colour (AC12).
const TONES: Record<Tone, string> = {
  info: 'border-l-slate-400 bg-slate-100 text-slate-900 dark:border-l-slate-500 dark:bg-slate-800/60 dark:text-slate-100',
  warn: 'border-l-amber-600 bg-amber-50 text-amber-950 dark:border-l-amber-500 dark:bg-amber-950/40 dark:text-amber-50',
  error: 'border-l-red-700 bg-red-50 text-red-950 dark:border-l-red-500 dark:bg-red-950/40 dark:text-red-50',
  good: 'border-l-accent-600 bg-accent-50 text-slate-900 dark:border-l-accent-300 dark:bg-accent-800/30 dark:text-slate-50',
}

/** A boxed message. Errors use role=alert so screen readers announce them. */
export default function Notice({ tone = 'info', title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      className={`animate-enter rounded-r-md border-l-[3px] px-4 py-3 text-sm leading-relaxed ${TONES[tone]}`}
    >
      {title && <p className="mb-0.5 font-semibold">{title}</p>}
      <div className="space-y-1">{children}</div>
    </div>
  )
}
