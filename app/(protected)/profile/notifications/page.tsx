import { NotificationsList } from '@/features/notifications/notifications-list'
import { Guard } from '@/lib/server/guard'

export default function Page() {
  return (
    <Guard>
      <NotificationsList />
    </Guard>
  )
}
