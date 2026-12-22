import { useEffect, useState } from 'react'
import { onRequestsInFlight } from '../lib/api'

/**
 * A thin moving bar under the header while the app waits for the server. It appears only after
 * 250 ms, so quick requests do not flicker it, and it is decorative (pages say in words what loads).
 */
export default function TopProgress() {
  const [busy, setBusy] = useState(false)
  const [shown, setShown] = useState(false)
  useEffect(() => onRequestsInFlight((n) => setBusy(n > 0)), [])
  useEffect(() => {
    if (!busy) {
      setShown(false)
      return
    }
    const t = setTimeout(() => setShown(true), 250)
    return () => clearTimeout(t)
  }, [busy])
  return (
    <div
      aria-hidden="true"
      data-testid="top-progress"
      data-active={shown || undefined}
      className={'pointer-events-none absolute inset-x-0 bottom-0 h-0.5 overflow-hidden transition-opacity duration-200 ' + (shown ? 'opacity-100' : 'opacity-0')}
    >
      <div className="h-full w-full origin-left animate-progress bg-accent-600 dark:bg-accent-300" />
    </div>
  )
}
