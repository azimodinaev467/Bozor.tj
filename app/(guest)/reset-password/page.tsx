import { privateMeta } from '@/lib/seo'
import { ResetForm } from '@/features/auth/reset-form'

export const metadata = privateMeta('Восстановление пароля', 'Новый пароль по коду из SMS.')

export default function Page() {
  return <ResetForm />
}
