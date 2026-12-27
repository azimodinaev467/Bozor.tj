import { privateMeta } from '@/lib/seo'
import { App } from '@/features/app'
import { Guard } from '@/lib/server/guard'

// Проверка стоит в самой странице: Next может отдать страницу, не выполняя layout.
export const metadata = privateMeta('Кабинет продавца', 'Управление магазином на Bozor.tj.')

export default function Page() {
  return (
    <Guard role="seller">
      <App panel="seller" />
    </Guard>
  )
}
