// Status is always shown in words, never by colour alone (AC12). The dot is decoration only.
type Tone = 'good' | 'warn' | 'bad' | 'neutral'

const PILLS: Record<Tone, [string, string]> = {
  good: ['bg-success-container text-on-success-container', 'bg-success'],
  warn: ['bg-warning-container text-on-warning-container', 'bg-warning'],
  bad: ['bg-error-container text-on-error-container', 'bg-error'],
  neutral: ['bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100', 'bg-slate-500 dark:bg-slate-400'],
}

export default function StatusBadge({ tone, children }: { tone: Tone; children: string }) {
  const [pill, dot] = PILLS[tone]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${pill}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {children}
    </span>
  )
}
