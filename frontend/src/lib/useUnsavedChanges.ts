import { useCallback, useEffect, useRef } from 'react'
import { useBlocker } from 'react-router'

export const LEAVE_MESSAGE = 'You have unsaved changes. Leave this page and lose them?'

/**
 * Warn before work is lost: on in-app navigation (menu, links, search, Back) and on closing or
 * reloading the tab. Call `allowNavigation()` right before navigating after a successful save,
 * because the `dirty` value from this render is still true at that moment.
 */
export function useUnsavedChanges(dirty: boolean): { allowNavigation: () => void } {
  const dirtyRef = useRef(dirty)
  const bypassRef = useRef(false)
  dirtyRef.current = dirty
  if (!dirty) bypassRef.current = false

  const blocker = useBlocker(
    useCallback(
      ({ currentLocation, nextLocation }) =>
        dirtyRef.current && !bypassRef.current && currentLocation.pathname !== nextLocation.pathname,
      [],
    ),
  )

  useEffect(() => {
    if (blocker.state !== 'blocked') return
    if (window.confirm(LEAVE_MESSAGE)) blocker.proceed()
    else blocker.reset()
  }, [blocker])

  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = '' // required by some browsers to show their own "leave site?" prompt
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  return {
    allowNavigation: useCallback(() => {
      bypassRef.current = true
    }, []),
  }
}
