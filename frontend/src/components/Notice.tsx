import type { ReactNode } from 'react'

type Tone = 'info' | 'warn' | 'error' | 'good'

// Tonal containers with a status rule on the left; the words carry the meaning, not the colour (AC12).
const TONES: Record<Tone, string> = {
  info: 'border-l-slate-400 bg-slate-100 text-slate-900 dark:border-l-slate-500 dark:bg-slate-800/60 dark:text-slate-100',
  warn: 'border-l-warning bg-warning-container/60 text-on-warning-container dark:bg-warning-container/50',
  error: 'border-l-error bg-error-container/70 text-on-error-container dark:bg-error-container/50',
  good: 'border-l-success bg-success-container/40 text-on-success-container dark:bg-success-container/50',
}

/** A boxed message. Errors use role=alert so screen readers announce them. */
export default function Notice({ tone = 'info', title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      className={`animate-enter rounded-r-lg border-l-[3px] px-4 py-3 text-sm leading-relaxed ${TONES[tone]}`}
    >
      {title && <p className="mb-0.5 font-semibold">{title}</p>}
      <div className="space-y-1">{children}</div>
    </div>
  )
}
