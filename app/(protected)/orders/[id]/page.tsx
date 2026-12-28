import { OrderView } from '@/features/orders/order-view'
import { ShopFrame } from '@/features/shop/shop-frame'
import { privateMeta } from '@/lib/seo'
import { Guard } from '@/lib/server/guard'

export const metadata = privateMeta('Заказ', 'Заказ на Bozor.tj.')

export default function Page() {
  return (
    <Guard>
      <ShopFrame>
        <h1 className="mb-5 text-3xl font-extrabold tracking-tight sm:text-4xl">Заказ</h1>
        <OrderView />
      </ShopFrame>
    </Guard>
  )
}
