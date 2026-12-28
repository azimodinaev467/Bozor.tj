import { ProductSkeleton } from '@/components/skeleton'
import { ShopFrame } from '@/features/shop/shop-frame'

export default function Loading() {
  return (
    <ShopFrame>
      <ProductSkeleton />
    </ShopFrame>
  )
}
