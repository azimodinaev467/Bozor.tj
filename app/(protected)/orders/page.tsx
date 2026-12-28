import { OrdersList } from '@/features/orders/orders-list'
import { ShopFrame } from '@/features/shop/shop-frame'
import { privateMeta } from '@/lib/seo'
import { Guard } from '@/lib/server/guard'

export const metadata = privateMeta('Мои заказы', 'Ваши заказы на Bozor.tj.')

export default function Page() {
  return (
    <Guard>
      <ShopFrame>
        <h1 className="mb-5 text-3xl font-extrabold tracking-tight sm:text-4xl">Мои заказы</h1>
        <OrdersList />
      </ShopFrame>
    </Guard>
  )
}
