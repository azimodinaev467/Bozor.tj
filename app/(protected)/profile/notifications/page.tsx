import { privateMeta } from '@/lib/seo'
import { NotificationsList } from '@/features/notifications/notifications-list'
import { Guard } from '@/lib/server/guard'

export const metadata = privateMeta('Уведомления', 'Ваши уведомления на Bozor.tj.')

export default function Page() {
  return (
    <Guard>
      <NotificationsList />
    </Guard>
  )
}
