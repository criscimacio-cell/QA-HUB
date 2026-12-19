import type { ReactNode } from 'react'

/** A titled section: hairline border, no shadow. */
export default function Card({ title, children }: { title: string; children: ReactNode }) {
  const id = `card-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  return (
    <section
      aria-labelledby={id}
      className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      <h2
        id={id}
        className="border-b border-slate-200 px-5 py-3 text-[0.9375rem] font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-50"
      >
        {title}
      </h2>
      <div className="px-5 py-4">{children}</div>
    </section>
  )
}
