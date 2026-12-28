import { TicketForm } from '@/features/chat/ticket-form'
import { ShopFrame } from '@/features/shop/shop-frame'
import { privateMeta } from '@/lib/seo'
import { Guard } from '@/lib/server/guard'

export const metadata = privateMeta('Поддержка', 'Обращение в поддержку Bozor.tj.')

export default function Page() {
  return (
    <Guard>
      <ShopFrame>
        <h1 className="mb-5 text-3xl font-extrabold tracking-tight sm:text-4xl">Поддержка</h1>
        <TicketForm />
      </ShopFrame>
    </Guard>
  )
}
