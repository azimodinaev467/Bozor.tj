import { LoginForm } from '@/features/auth/login-form'
import { safeNext } from '@/lib/safe-next'

export const metadata = { title: 'Вход — Bozor.tj' }

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  return <LoginForm next={safeNext(next)} required={next !== undefined} />
}
