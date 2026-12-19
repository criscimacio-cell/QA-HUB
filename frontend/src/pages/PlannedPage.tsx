import { Link } from 'react-router'
import type { Section } from '../sections'
import { usePageTitle } from './PageTitle'

export default function PlannedPage({ section }: { section: Section }) {
  usePageTitle(section.label)
  return (
    <section className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold">{section.label}</h1>
      <p>{section.purpose}</p>
      <p className="rounded border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
        Planned for Phase {section.phase}. Nothing here works yet.
      </p>
      <p>
        <Link to="/" className="text-accent-700 underline dark:text-accent-300">
          Back to Dashboard
        </Link>
      </p>
    </section>
  )
}
