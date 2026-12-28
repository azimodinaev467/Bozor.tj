import Link from 'next/link'
import type { InputHTMLAttributes, ReactNode, Ref } from 'react'
import { field, secondary, surface } from '@/lib/styles'
import { isConnectionError } from './api'

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-canvas p-4 text-ink">
      <div className={`${surface} grid w-full max-w-md gap-4 p-6 sm:p-8`}>
        <Link href="/" className="text-3xl font-extrabold tracking-tight text-brand">
          Bozor<span className="text-brand">.tj</span>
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

export function FormError({ error, retry }: { error: Error | null; retry?: () => void }) {
  return error ? (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-danger">
      <p>{error.message}</p>
      {retry && isConnectionError(error) && (
        <button type="button" className={`${secondary} text-ink`} onClick={retry}>
          Повторить
        </button>
      )}
    </div>
  ) : null
}
