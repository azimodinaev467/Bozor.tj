'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { secondary } from '@/lib/styles'
import { useConversations } from './api'
import { ChatList } from './chat-list'

export function SellerChats() {
  const router = useRouter()
  const list = useConversations('seller')
  return (
    <div className="grid gap-4">
      <Link href="/chats/new" className={`${secondary} justify-self-start`}>
        Поддержка
      </Link>
      <ChatList
        query={list}
        empty="Переписок с покупателями пока нет. Они появляются по оплаченным заказам."
        open={(id) => router.push(`/chats/${id}?from=shop`)}
      />
    </div>
  )
}
