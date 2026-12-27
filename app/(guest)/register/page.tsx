import { privateMeta } from '@/lib/seo'
import { RegisterForm } from '@/features/auth/register-form'
import { safeNext } from '@/lib/safe-next'

export const metadata = privateMeta('Регистрация', 'Регистрация покупателя на Bozor.tj.')

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <RegisterForm next={safeNext((await searchParams).next)} />
}
