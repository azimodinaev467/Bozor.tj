import { App } from '@/features/app'
import { Guard } from '@/lib/server/guard'

export default function Page() {
  return (
    <Guard role="admin">
      <App panel="admin" initialSection="Заявки" />
    </Guard>
  )
}
