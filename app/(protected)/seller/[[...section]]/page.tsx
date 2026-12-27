import { App } from '@/features/app'
import { Guard } from '@/lib/server/guard'

// Проверка стоит в самой странице: Next может отдать страницу, не выполняя layout.
export default function Page() {
  return (
    <Guard role="seller">
      <App initialPath="/seller" />
    </Guard>
  )
}
