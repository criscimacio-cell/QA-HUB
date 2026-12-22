import Spinner from './Spinner'

/**
 * What a page shows while its data loads: the words (for everyone, screen readers included), a spinner,
 * and grey placeholder lines in roughly the shape of what is coming, so the page does not jump.
 */
export default function Loading({ label, lines = 4, card = true }: { label: string; lines?: number; card?: boolean }) {
  return (
    <div role="status" aria-live="polite" className="space-y-4">
      <p className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
        <Spinner />
        {label}
      </p>
      <div aria-hidden="true" className={card ? 'space-y-3 rounded-lg border border-slate-200 p-5 dark:border-slate-800' : 'space-y-3'}>
        <div className="skeleton h-5 w-1/3" />
        {Array.from({ length: lines }, (_, i) => (
          <div key={i} className="skeleton h-3.5" style={{ width: `${[92, 78, 85, 64, 88, 70][i % 6]}%` }} />
        ))}
      </div>
    </div>
  )
}
