import { privateMeta } from '@/lib/seo'
import { ShopFrame } from '@/features/shop/shop-frame'
import { CartView } from '@/features/saved/cart-view'
import { Guard } from '@/lib/server/guard'

export const metadata = privateMeta('Корзина', 'Ваша корзина на Bozor.tj.')

export default function Page() {
  return (
    <Guard>
      <ShopFrame>
        <h1 className="mb-5 text-3xl font-extrabold tracking-tight sm:text-4xl">Корзина</h1>
        <CartView />
      </ShopFrame>
    </Guard>
  )
}
