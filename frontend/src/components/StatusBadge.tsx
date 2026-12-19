// Status is always shown in words, never by colour alone (AC12).
type Tone = 'good' | 'warn' | 'bad' | 'neutral'

const TONES: Record<Tone, string> = {
  good: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100',
  warn: 'bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100',
  bad: 'bg-red-100 text-red-900 dark:bg-red-900 dark:text-red-100',
  neutral: 'bg-slate-200 text-slate-900 dark:bg-slate-700 dark:text-slate-100',
}

export default function StatusBadge({ tone, children }: { tone: Tone; children: string }) {
  return <span className={`inline-block rounded px-2 py-0.5 text-sm font-medium ${TONES[tone]}`}>{children}</span>
}
