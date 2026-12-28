import { privateMeta } from '@/lib/seo'
import { ShopFrame } from '@/features/shop/shop-frame'
import { FavoritesView } from '@/features/saved/favorites-view'
import { Guard } from '@/lib/server/guard'

export const metadata = privateMeta('Избранное', 'Сохранённые товары на Bozor.tj.')

export default function Page() {
  return (
    <Guard>
      <ShopFrame>
        <h1 className="mb-5 text-3xl font-extrabold tracking-tight sm:text-4xl">Избранное</h1>
        <FavoritesView />
      </ShopFrame>
    </Guard>
  )
}
