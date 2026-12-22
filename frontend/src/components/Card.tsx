import type { ReactNode } from 'react'

/** A titled section: white surface, hairline border and an inset hairline under the title. No shadow. */
export default function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const id = `card-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  return (
    <section aria-labelledby={id} className="rounded-lg border border-slate-200 bg-white px-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex min-h-14 items-center justify-between gap-3 border-b border-slate-200 py-3.5 dark:border-slate-800">
        <h2 id={id} className="font-display text-[1.0625rem] font-semibold tracking-[-0.01em] text-slate-900 dark:text-slate-50">
          {title}
        </h2>
        {action}
      </div>
      <div className="py-5">{children}</div>
    </section>
  )
}
