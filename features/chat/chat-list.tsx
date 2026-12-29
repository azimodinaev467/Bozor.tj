'use client'

import { ticketStatusNames, type Conversation } from '@bozor/shared'
import { BusyButton } from '@/components/busy'
import { Empty, LoadError } from '@/components/query-state'
import { ListSkeleton } from '@/components/skeleton'
import { when } from '@/features/orders/format'
import { secondary, surface } from '@/lib/styles'
import { Count } from './badge'

interface Query {
  data?: { pages: { items: Conversation[] }[] }
  error: Error | null
  isError: boolean
  refetch: () => unknown
  hasNextPage: boolean
  isFetchingNextPage: boolean
  fetchNextPage: () => unknown
}

export const subtitle = (chat: Conversation) =>
  [chat.status && ticketStatusNames[chat.status], chat.orderId && `Заказ №${chat.orderId}`].filter(Boolean).join(' · ')

export function ChatList({
  query,
  empty,
  open,
  markShop = false,
}: {
  query: Query
  empty: string
  open: (id: string) => void
  // В общем списке переписки покупателей магазина отличаются от своих покупок.
  markShop?: boolean
}) {
  if (!query.data) return query.isError && query.error ? <LoadError error={query.error} retry={() => query.refetch()} /> : <ListSkeleton />
  const chats = query.data.pages.flatMap((page) => page.items)
  if (!chats.length) return <Empty>{empty}</Empty>
  return (
    <ul className="grid gap-3">
      {chats.map((chat) => (
        <li key={chat.id}>
          <button type="button" className={`${surface} grid w-full cursor-pointer gap-1 p-4 text-left`} onClick={() => open(chat.id)}>
            <span className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate font-extrabold">{chat.title}</span>
              <Count value={chat.unread} />
            </span>
            {markShop && chat.role === 'seller' && <span className="text-sm text-muted">Покупатель вашего магазина</span>}
            {subtitle(chat) && <span className="text-sm font-semibold text-brand">{subtitle(chat)}</span>}
            <span className="truncate text-sm">{chat.lastText}</span>
            <span className="text-xs text-muted">{when(chat.updatedAt)}</span>
          </button>
        </li>
      ))}
      {query.hasNextPage && (
        <li>
          <BusyButton className={secondary} busy={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
            Показать ещё
          </BusyButton>
        </li>
      )}
    </ul>
  )
}
