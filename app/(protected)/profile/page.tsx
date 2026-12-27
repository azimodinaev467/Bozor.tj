import { privateMeta } from '@/lib/seo'
import { ProfilePage } from '@/features/shop/profile-page'
import { ShopFrame } from '@/features/shop/shop-frame'
import { Guard } from '@/lib/server/guard'

export const metadata = privateMeta('Профиль', 'Ваш профиль на Bozor.tj.')

export default function Page() {
  return (
    <Guard>
      <ShopFrame>
        <ProfilePage />
      </ShopFrame>
    </Guard>
  )
}
