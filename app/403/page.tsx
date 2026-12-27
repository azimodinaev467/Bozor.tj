import { privateMeta } from '@/lib/seo'
import { Forbidden } from '@/components/forbidden'

export const metadata = privateMeta('Нет доступа', 'У вас нет прав на эту страницу.')

export default function Page() {
  return <Forbidden />
}
