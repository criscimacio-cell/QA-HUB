import { useState } from 'react'
import Button from '../../components/Button'
import { TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import type { ApiError, FieldDef, SensitiveMatch } from '../../lib/api'

export const NOT_PROVIDED = 'Not provided'

interface Props {
  fields: FieldDef[]
  values: Record<string, string>
  onChange: (key: string, value: string) => void
  missing: string[]
}

/** One input per template field. Fields still "Not provided" are labelled, never hidden. */
export function FieldsEditor({ fields, values, onChange, missing }: Props) {
  return (
    <div className="space-y-4">
      {fields.map((f) => (
        <TextField
          key={f.key}
          label={f.label}
          value={values[f.key] ?? ''}
          onChange={(v) => onChange(f.key, v)}
          multiline={f.multiline}
          rows={f.key === 'steps_to_reproduce' ? 5 : 3}
          help={f.help || undefined}
          required={f.required}
          badge={
            missing.includes(f.key) ? (
              <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-sm font-normal text-amber-900 dark:bg-amber-900 dark:text-amber-100">
                Not provided
              </span>
            ) : null
          }
        />
      ))}
    </div>
  )
}

/** Shown after the server refused to save because text looks like patient data or a secret (409). */
export function SensitiveWarning({
  matches,
  onConfirm,
  onCancel,
  busy,
}: {
  matches: SensitiveMatch[]
  onConfirm: () => void
  onCancel: () => void
  busy: boolean
}) {
  const [checked, setChecked] = useState(false)
  return (
    <Notice tone="warn" title="This looks like patient data or a secret">
      <p>Nothing was saved. Remove it if you can. Patient data must not be stored in this app.</p>
      <ul className="list-disc pl-6">
        {matches.map((m, i) => (
          <li key={i}>
            {m.field ? <strong>{m.field}: </strong> : null}
            {m.label} — <code>{m.excerpt}</code>
          </li>
        ))}
      </ul>
      <label className="mt-2 flex items-center gap-2">
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />I checked: this is
        not patient data or a real secret (for example, test data).
      </label>
      <div className="mt-2 flex gap-2">
        <Button disabled={!checked || busy} onClick={onConfirm}>
          Save anyway
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Go back and edit
        </Button>
      </div>
    </Notice>
  )
}

/** Matches from a 409 sensitive_data_detected error, else null. */
export function sensitiveMatches(err: ApiError): SensitiveMatch[] | null {
  if (err.code !== 'sensitive_data_detected') return null
  return err.details.map((d) => {
    const [label, ...rest] = d.issue.split(': ')
    return { field: d.field ?? '', kind: '', label, excerpt: rest.join(': ') }
  })
}

/** Drop "Not provided" placeholders before sending, so the server decides what is missing. */
export function cleanBody(values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(values)) if (v.trim() && v.trim() !== NOT_PROVIDED) out[k] = v
  return out
}
