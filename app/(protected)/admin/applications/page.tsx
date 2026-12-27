import { privateMeta } from '@/lib/seo'
import { App } from '@/features/app'
import { Guard } from '@/lib/server/guard'

export const metadata = privateMeta('Заявки продавцов', 'Проверка заявок продавцов.')

export default function Page() {
  return (
    <Guard role="admin">
      <App panel="admin" initialSection="Заявки" />
    </Guard>
  )
}
