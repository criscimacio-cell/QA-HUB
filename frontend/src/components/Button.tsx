import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'danger'

// Primary is ink (near-black), not a colour: the accent is kept for links, focus and state.
const VARIANTS: Record<Variant, string> = {
  primary:
    'border border-slate-900 bg-slate-900 text-white hover:bg-slate-700 hover:border-slate-700 dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white',
  secondary:
    'border border-slate-300 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-800',
  danger: 'border border-red-800 bg-red-800 text-white hover:bg-red-900 hover:border-red-900',
}

export const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium leading-6 ' +
  'transition-colors duration-100 disabled:cursor-not-allowed disabled:opacity-50 '

export default function Button({
  className = '',
  variant = 'primary',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" {...props} className={BUTTON_BASE + VARIANTS[variant] + ' ' + className} />
}

/** Same look as a secondary button, for downloads. */
export function LinkButton({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} className={BUTTON_BASE + VARIANTS.secondary}>
      {children}
    </a>
  )
}
