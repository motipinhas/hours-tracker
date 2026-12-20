import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'

const variants: Record<Variant, string> = {
  primary: 'bg-sky-500 text-slate-950 font-semibold',
  secondary: 'border border-slate-700 text-slate-100',
  danger: 'bg-rose-500 text-white font-semibold',
  ghost: 'text-slate-300',
}

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={`rounded-xl px-4 py-3 transition active:scale-[0.98] disabled:opacity-50 ${variants[variant]} ${className}`}
    />
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm text-slate-400">{label}</span>
      {children}
    </label>
  )
}

export const inputClass =
  'w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-base outline-none focus:border-sky-400'

export function ErrorText({ error }: { error: string | null }) {
  return error ? <p className="rounded-lg bg-rose-950 px-3 py-2 text-sm text-rose-300">{error}</p> : null
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}
