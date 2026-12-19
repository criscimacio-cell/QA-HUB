export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export function formatDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export const TICKET_TYPE_LABELS: Record<string, string> = {
  defect: 'Defect',
  task: 'Task',
  enhancement: 'Enhancement',
  user_story: 'User story',
  security_finding: 'Security finding',
  qa_finding: 'QA finding',
  investigation: 'Investigation',
  comment: 'Comment',
  release_announcement: 'Release announcement',
  clarification: 'Clarification request',
  test_summary: 'Test summary',
  hotfix_request: 'Hotfix request',
}

export const SEVERITY_LABELS: Record<string, string> = {
  S1: 'S1 Critical',
  S2: 'S2 Major',
  S3: 'S3 Minor',
  S4: 'S4 Trivial',
}

/** Copy text; falls back to a hidden textarea where the Clipboard API is missing. */
export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  const ok = document.execCommand('copy')
  ta.remove()
  if (!ok) throw new Error('copy failed')
}
