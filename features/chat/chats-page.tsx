'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { primary, secondary } from '@/lib/styles'
import { useConversation, useConversations } from './api'
import { ChatList } from './chat-list'
import { Thread } from './thread'

export function ChatsPage() {
  const router = useRouter()
  const list = useConversations('buyer')
  return (
    <div className="grid gap-4">
      <Link href="/chats/new" className={`${primary} justify-self-start`}>
        Поддержка
      </Link>
      <ChatList
        query={list}
        empty="Переписок пока нет. Чат с магазином открывается из оплаченного заказа."
        open={(id) => router.push(`/chats/${id}`)}
      />
    </div>
  )
}

export function ChatPage() {
  const id = encodeURIComponent(useParams<{ id: string }>().id)
  const role = useConversation(id).data?.role
  const back = role === 'seller' ? '/seller/chats' : role === 'staff' || role === 'observer' ? '/admin' : '/chats'
  return (
    <div className="mx-auto grid max-w-3xl gap-3">
      <Link href={back} className={`${secondary} justify-self-start`}>
        ← Назад
      </Link>
      <Thread id={id} />
    </div>
  )
}
