import { privateMeta } from '@/lib/seo'
import { BecomeSeller } from '@/features/sellers/become-seller'
import { Guard } from '@/lib/server/guard'

export const metadata = privateMeta('Открыть магазин', 'Заявка на открытие магазина на Bozor.tj.')

export default function Page() {
  return (
    <Guard deny="admin">
      <BecomeSeller />
    </Guard>
  )
}
