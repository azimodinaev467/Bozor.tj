import { ShopFrame } from '@/features/shop/shop-frame'
import { ComingSoon } from '@/features/shop/coming-soon'
import { Guard } from '@/lib/server/guard'

export default function Page() {
  return (
    <Guard>
      <ShopFrame>
        <ComingSoon title="Корзина">Корзина и заказы заработают на следующем этапе.</ComingSoon>
      </ShopFrame>
    </Guard>
  )
}
