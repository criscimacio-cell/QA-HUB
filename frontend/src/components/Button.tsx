import type { ButtonHTMLAttributes } from 'react'
import Spinner from './Spinner'

type Variant = 'primary' | 'secondary' | 'danger'

// Primary is ink (near-black), not a colour: the accent is kept for links, focus and state.
const VARIANTS: Record<Variant, string> = {
  primary:
    'border border-slate-900 bg-slate-900 text-white shadow-[0_1px_0_rgb(255_255_255/0.12)_inset,0_1px_2px_rgb(15_23_42/0.18)] hover:bg-slate-700 hover:border-slate-700 hover:shadow-[0_1px_0_rgb(255_255_255/0.12)_inset,0_4px_10px_-2px_rgb(15_23_42/0.28)] dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white',
  secondary:
    'border border-slate-300 bg-white text-slate-900 shadow-[0_1px_2px_rgb(15_23_42/0.06)] hover:border-slate-400 hover:bg-slate-50 hover:shadow-[0_3px_8px_-2px_rgb(15_23_42/0.12)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-800',
  danger:
    'border border-red-800 bg-red-800 text-white shadow-[0_1px_2px_rgb(127_29_29/0.25)] hover:bg-red-900 hover:border-red-900 hover:shadow-[0_4px_10px_-2px_rgb(127_29_29/0.35)]',
}

// Motion: lifts 1px on hover, presses in on click, eases back. Disabled buttons stay still.
export const BUTTON_BASE =
  'relative inline-flex items-center justify-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium leading-6 select-none ' +
  'transition-[transform,background-color,border-color,box-shadow,color] duration-150 ease-[var(--ease-out-quart)] ' +
  'enabled:hover:-translate-y-px enabled:active:translate-y-0 enabled:active:scale-[0.97] enabled:active:duration-75 ' +
  'disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none '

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
    <a href={href} className={BUTTON_BASE + VARIANTS.secondary + ' hover:-translate-y-px active:scale-[0.97]'}>
      {children}
    </a>
  )
}
