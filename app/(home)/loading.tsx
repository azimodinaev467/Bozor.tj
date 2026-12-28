import { HomeSkeleton } from '@/components/skeleton'
import { ShopFrame } from '@/features/shop/shop-frame'

export default function Loading() {
  return (
    <ShopFrame home>
      <HomeSkeleton />
    </ShopFrame>
  )
}
