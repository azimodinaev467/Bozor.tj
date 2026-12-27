import { privateMeta } from '@/lib/seo'
import { ShopFrame } from '@/features/shop/shop-frame'
import { ComingSoon } from '@/features/shop/coming-soon'
import { Guard } from '@/lib/server/guard'

export const metadata = privateMeta('Чаты', 'Переписка с продавцами и поддержкой.')

export default function Page() {
  return (
    <Guard>
      <ShopFrame>
        <ComingSoon title="Чаты">Чаты с продавцами и поддержкой заработают позже.</ComingSoon>
      </ShopFrame>
    </Guard>
  )
}
