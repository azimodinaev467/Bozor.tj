import { privateMeta } from '@/lib/seo'
import { LoginForm } from '@/features/auth/login-form'
import { safeNext } from '@/lib/safe-next'

export const metadata = privateMeta('Вход', 'Вход на Bozor.tj по номеру телефона.')

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  return <LoginForm next={safeNext(next)} required={next !== undefined} />
}
