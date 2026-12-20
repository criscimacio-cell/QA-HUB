import { useId, type ReactNode } from 'react'

export const INPUT =
  'mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-[0.9375rem] placeholder:text-slate-500 ' +
  'aria-[invalid=true]:border-red-700 dark:border-slate-700 dark:bg-slate-950 dark:placeholder:text-slate-400'

interface FieldProps {
  label: string
  value: string
  onChange: (v: string) => void
  multiline?: boolean
  rows?: number
  help?: string
  error?: string
  required?: boolean
  placeholder?: string
  /** Extra text after the label, e.g. "missing". */
  badge?: ReactNode
}

/** Labelled text input or textarea with help and error text tied to it (AC12). */
export function TextField({ label, value, onChange, multiline, rows = 3, help, error, required, placeholder, badge }: FieldProps) {
  const id = useId()
  const described = [help ? `${id}-help` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined
  const common = {
    id,
    value,
    placeholder,
    'aria-invalid': !!error,
    'aria-describedby': described,
    'aria-required': required || undefined,
    className: INPUT,
  }
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-800 dark:text-slate-200">
        {label}
        {required && <span className="font-normal text-slate-600 dark:text-slate-300"> (required)</span>}
        {badge}
      </label>
      {multiline ? (
        <textarea {...common} rows={rows} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input {...common} onChange={(e) => onChange(e.target.value)} />
      )}
      {help && (
        <p id={`${id}-help`} className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          {help}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} className="mt-1 text-sm text-red-800 dark:text-red-200">
          {error}
        </p>
      )}
    </div>
  )
}

interface SelectProps {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  inline?: boolean
}

export function SelectField({ label, value, onChange, options, inline }: SelectProps) {
  const id = useId()
  return (
    <div className={inline ? 'flex min-w-0 max-w-full items-center gap-2' : 'min-w-0 max-w-full'}>
      <label htmlFor={id} className={inline ? 'text-sm font-medium' : 'block text-sm font-medium text-slate-800 dark:text-slate-200'}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={
          (inline ? '' : 'mt-1 ') +
          // max-w-full: a long option (e.g. a lesson title) must not push the page wider than a phone.
          'min-w-0 max-w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-[0.9375rem] dark:border-slate-700 dark:bg-slate-950'
        }
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}
