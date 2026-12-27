import { RegisterForm } from '@/features/auth/register-form'
import { safeNext } from '@/lib/safe-next'

export const metadata = { title: 'Регистрация — Bozor.tj' }

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <RegisterForm next={safeNext((await searchParams).next)} />
}
