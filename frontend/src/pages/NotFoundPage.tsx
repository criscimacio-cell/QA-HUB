import { Link } from 'react-router'
import { usePageTitle } from './PageTitle'

export default function NotFoundPage() {
  usePageTitle('Page not found')
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p>
        <Link to="/" className="text-accent-700 underline dark:text-accent-300">
          Go to Dashboard
        </Link>
      </p>
    </section>
  )
}
