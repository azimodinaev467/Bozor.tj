import { ProfilePage } from '@/features/shop/profile-page'
import { ShopFrame } from '@/features/shop/shop-frame'
import { Guard } from '@/lib/server/guard'

export default function Page() {
  return (
    <Guard>
      <ShopFrame>
        <ProfilePage />
      </ShopFrame>
    </Guard>
  )
}
