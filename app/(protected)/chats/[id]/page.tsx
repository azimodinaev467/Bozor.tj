import { ChatPage } from '@/features/chat/chats-page'
import { ShopFrame } from '@/features/shop/shop-frame'
import { privateMeta } from '@/lib/seo'
import { Guard } from '@/lib/server/guard'

export const metadata = privateMeta('Чат', 'Переписка на Bozor.tj.')

export default function Page() {
  return (
    <Guard>
      <ShopFrame>
        <ChatPage />
      </ShopFrame>
    </Guard>
  )
}
