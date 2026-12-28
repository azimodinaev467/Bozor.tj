import { CheckoutView } from '@/features/orders/checkout-view'
import { ShopFrame } from '@/features/shop/shop-frame'
import { privateMeta } from '@/lib/seo'
import { Guard } from '@/lib/server/guard'

export const metadata = privateMeta('Оформление заказа', 'Оформление заказа на Bozor.tj.')

export default function Page() {
  return (
    <Guard>
      <ShopFrame>
        <h1 className="mb-5 text-3xl font-extrabold tracking-tight sm:text-4xl">Оформление заказа</h1>
        <CheckoutView />
      </ShopFrame>
    </Guard>
  )
}
