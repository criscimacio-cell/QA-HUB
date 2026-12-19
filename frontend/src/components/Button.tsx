import type { ButtonHTMLAttributes } from 'react'

export default function Button({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={
        'rounded bg-accent-700 px-4 py-2 text-sm font-medium text-white hover:bg-accent-800 ' +
        'disabled:cursor-not-allowed disabled:opacity-60 ' +
        className
      }
    />
  )
}
