import { privateMeta } from '@/lib/seo'
import { ShopFrame } from '@/features/shop/shop-frame'
import { ComingSoon } from '@/features/shop/coming-soon'
import { Guard } from '@/lib/server/guard'

export const metadata = privateMeta('Избранное', 'Сохранённые товары на Bozor.tj.')

export default function Page() {
  return (
    <Guard>
      <ShopFrame>
        <ComingSoon title="Избранное">Избранное заработает вместе с корзиной.</ComingSoon>
      </ShopFrame>
    </Guard>
  )
}
