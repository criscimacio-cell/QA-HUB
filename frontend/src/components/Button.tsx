import type { ButtonHTMLAttributes } from 'react'
import Spinner from './Spinner'

type Variant = 'primary' | 'secondary' | 'danger'

// Primary is ink (navy), not the accent: the accent is kept for links, focus and state. Flat: no shadows.
const VARIANTS: Record<Variant, string> = {
  primary:
    'border border-slate-900 bg-slate-900 text-white hover:border-slate-800 hover:bg-slate-800 dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white',
  secondary:
    'border border-slate-300 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-500 dark:hover:bg-slate-800',
  danger: 'border border-error bg-error text-white hover:opacity-90 dark:text-slate-950',
}

// Motion (docs/DESIGN_SYSTEM.md): colour, border and opacity change in 120 ms; nothing moves.
export const BUTTON_BASE =
  'relative inline-flex items-center justify-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-semibold leading-6 select-none ' +
  'transition-[background-color,border-color,color,opacity] duration-[120ms] ease-out ' +
  'disabled:cursor-not-allowed disabled:opacity-50 '

export default function Button({
  className = '',
  variant = 'primary',
  loading = false,
  disabled,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={BUTTON_BASE + VARIANTS[variant] + (loading ? ' disabled:cursor-progress disabled:opacity-80 ' : ' ') + className}
    >
      {loading && <Spinner />}
      {children}
    </button>
  )
}

/** Same look as a secondary button, for downloads. */
export function LinkButton({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} className={BUTTON_BASE + VARIANTS.secondary}>
      {children}
    </a>
  )
}
