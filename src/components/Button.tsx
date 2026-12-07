import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { vibrate } from '../lib/device'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'md' | 'lg' | 'xl'
  full?: boolean
  children: ReactNode
  /** Skip the haptic tick (used when the handler fires its own pattern). */
  silent?: boolean
}

const variants: Record<Variant, string> = {
  primary: 'bg-volt text-bg font-semibold',
  secondary: 'bg-card-2 text-ink font-semibold',
  ghost: 'bg-transparent text-ink-2 font-medium',
  danger: 'bg-card-2 text-danger font-semibold',
}
const sizes = {
  md: 'h-14 px-5 text-base rounded-2xl',
  lg: 'h-16 px-6 text-lg rounded-2xl',
  xl: 'h-[72px] px-6 text-3xl rounded-3xl',
}

/** Every tappable control is at least 56 × 56 px, with instant visual + haptic feedback. */
export function Button({ variant = 'secondary', size = 'md', full, className = '', children, silent, onClick, ...rest }: Props) {
  return (
    <button
      type="button"
      className={`tap btn-press inline-flex items-center justify-center gap-2 select-none disabled:opacity-40 disabled:pointer-events-none ${variants[variant]} ${sizes[size]} ${full ? 'w-full' : ''} ${className}`}
      onClick={(e) => {
        if (!silent) vibrate(8)
        onClick?.(e)
      }}
      {...rest}
    >
      {children}
    </button>
  )
}

/** Square icon button, 56 × 56. */
export function IconButton({ className = '', children, label, onClick, silent, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; silent?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={`tap btn-press inline-flex items-center justify-center rounded-2xl bg-card-2 text-ink disabled:opacity-40 ${className}`}
      onClick={(e) => {
        if (!silent) vibrate(8)
        onClick?.(e)
      }}
      {...rest}
    >
      {children}
    </button>
  )
}
