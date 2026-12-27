import Link from 'next/link'
import type { InputHTMLAttributes, ReactNode, Ref } from 'react'
import { field, surface } from '@/lib/styles'

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-canvas p-4 text-ink">
      <div className={`${surface} grid w-full max-w-md gap-4 p-6 sm:p-8`}>
        <Link href="/" className="text-3xl font-extrabold tracking-tight text-accent">
          Bozor<span className="text-caramel">.tj</span>
        </Link>
        <h1 className="text-2xl font-extrabold">{title}</h1>
        {children}
      </div>
    </div>
  )
}

export function Field({
  label,
  error,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; ref?: Ref<HTMLInputElement> }) {
  return (
    <label className="grid gap-1 text-sm font-semibold">
      {label}
      <input className={field} aria-invalid={Boolean(error)} {...input} />
      {error && <span className="font-normal text-danger">{error}</span>}
    </label>
  )
}

export function FormError({ error }: { error: Error | null }) {
  return error ? (
    <p role="alert" className="text-sm font-semibold text-danger">
      {error.message}
    </p>
  ) : null
}
