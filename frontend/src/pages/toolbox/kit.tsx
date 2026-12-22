// Small shared pieces for the Toolbox screens.
import { useId, useRef, useState, type ReactNode } from 'react'
import Button from '../../components/Button'
import { copyText } from '../../lib/format'
import { downloadBlob } from '../../lib/toolsPro'

export const PRE = 'mt-1 max-h-[28rem] overflow-auto rounded bg-slate-100 p-3 text-sm dark:bg-slate-950'

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      variant="secondary"
      className="px-2 py-1"
      onClick={async () => {
        await copyText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }}
    >
      {copied ? (
        <>
          <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3.5 w-3.5 animate-pop text-emerald-700 dark:text-emerald-400">
            <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Copied
        </>
      ) : (
        label
      )}
    </Button>
  )
}

/** A labelled output block with Copy and (optionally) Download. */
export function Result({
  label,
  value,
  filename,
  mime = 'text/plain',
  copy = true,
  children,
}: {
  label: string
  value: string
  filename?: string
  mime?: string
  /** Show the built-in Copy button (turn off when `value` is only a preview). */
  copy?: boolean
  children?: ReactNode
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{label}</span>
        <div className="flex flex-wrap gap-2">
          {children}
          {copy && <CopyButton text={value} label={`Copy ${/^[A-Z][a-z]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label}`} />}
          {filename && (
            <Button variant="secondary" className="px-2 py-1" onClick={() => downloadBlob(filename, value, mime)}>
              Download
            </Button>
          )}
        </div>
      </div>
      <pre aria-label={label} tabIndex={0} className={PRE}>
        {value}
      </pre>
    </div>
  )
}

/** Radio buttons that look like a segmented control. */
export function Choice<T extends string>({
  legend,
  value,
  onChange,
  options,
}: {
  legend: string
  value: T
  onChange: (v: T) => void
  options: readonly { value: T; label: string }[]
}) {
  const name = useId()
  return (
    <fieldset className="flex flex-wrap items-center gap-2">
      <legend className="sr-only">{legend}</legend>
      <span aria-hidden="true" className="text-sm font-medium text-slate-700 dark:text-slate-300">
        {legend}
      </span>
      <div className="inline-flex flex-wrap overflow-hidden rounded-md border border-slate-300 dark:border-slate-700">
        {options.map((o) => (
          <label
            key={o.value}
            className={
              'relative cursor-pointer border-r border-slate-300 px-2.5 py-1 text-sm last:border-r-0 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-600 dark:border-slate-700 ' +
              (o.value === value
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800')
            }
          >
            <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="inline-flex items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

/** A button that opens a file picker. Reads text, or bytes when `asBytes`. */
export function FileButton({
  label = 'Load file',
  accept,
  maxBytes = 50 * 1024 * 1024,
  onText,
  onBytes,
  onError,
}: {
  label?: string
  accept?: string
  maxBytes?: number
  onText?: (text: string, name: string) => void
  onBytes?: (bytes: Uint8Array, name: string) => void
  onError?: (msg: string) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button variant="secondary" className="px-2 py-1" onClick={() => ref.current?.click()}>
        {label}
      </Button>
      <input
        ref={ref}
        type="file"
        accept={accept}
        aria-label={label}
        tabIndex={-1}
        className="sr-only"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          if (f.size > maxBytes) {
            onError?.(`The file is larger than ${Math.round(maxBytes / 1024 / 1024)} MB.`)
            return
          }
          if (onBytes) onBytes(new Uint8Array(await f.arrayBuffer()), f.name)
          else onText?.(await f.text(), f.name)
        }}
      />
    </>
  )
}

/** One-line facts such as "12 keys · depth 3". */
export function Facts({ items }: { items: (string | false | null | undefined)[] }) {
  const shown = items.filter(Boolean) as string[]
  if (!shown.length) return null
  return <p className="text-sm text-slate-700 dark:text-slate-300">{shown.join(' · ')}</p>
}

export function Mono({ children }: { children: ReactNode }) {
  return <span className="font-mono">{children}</span>
}

export const TH = 'pr-4 pb-1 text-left font-medium'
export const TD = 'py-1 pr-4 align-top'
export const ROW = 'border-t border-slate-200 dark:border-slate-800'
