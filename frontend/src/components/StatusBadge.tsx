// Status is always shown in words, never by colour alone (AC12). The dot is decoration only.
type Tone = 'good' | 'warn' | 'bad' | 'neutral'

const DOTS: Record<Tone, string> = {
  good: 'bg-emerald-600 dark:bg-emerald-400',
  warn: 'bg-amber-600 dark:bg-amber-400',
  bad: 'bg-red-700 dark:bg-red-400',
  neutral: 'bg-slate-400',
}

export default function StatusBadge({ tone, children }: { tone: Tone; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${DOTS[tone]}`} />
      {children}
    </span>
  )
}
