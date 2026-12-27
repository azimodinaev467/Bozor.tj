import { LoginForm } from '@/features/auth/login-form'
import { safeNext } from '@/lib/safe-next'

export const metadata = { title: 'Вход — Bozor.tj' }

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <LoginForm next={safeNext((await searchParams).next)} />
}
