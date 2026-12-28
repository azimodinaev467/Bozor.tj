import { ChatsPage } from '@/features/chat/chats-page'
import { ShopFrame } from '@/features/shop/shop-frame'
import { privateMeta } from '@/lib/seo'
import { Guard } from '@/lib/server/guard'

export const metadata = privateMeta('Чаты', 'Переписка с магазинами и поддержкой.')

export default function Page() {
  return (
    <Guard>
      <ShopFrame>
        <h1 className="mb-5 text-3xl font-extrabold tracking-tight sm:text-4xl">Чаты</h1>
        <ChatsPage />
      </ShopFrame>
    </Guard>
  )
}
