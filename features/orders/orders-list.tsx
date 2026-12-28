'use client'

import Link from 'next/link'
import { BusyButton } from '@/components/busy'
import { Empty, LoadError } from '@/components/query-state'
import { ListSkeleton } from '@/components/skeleton'
import { money } from '@/lib/format'
import { secondary, surface } from '@/lib/styles'
import { useMyOrders } from './api'
import { statusText, when } from './format'

export function OrdersList() {
  const list = useMyOrders()
  const orders = list.data?.pages.flatMap((page) => page.items) ?? []
  if (!list.data) return list.isError ? <LoadError error={list.error} retry={() => list.refetch()} /> : <ListSkeleton />
  if (!orders.length) return <Empty>Заказов пока нет.</Empty>
  return (
    <div className="grid gap-3">
      {orders.map((order) => (
        <Link
          key={order.id}
          href={order.status === 'awaiting_payment' ? `/pay/${order.checkoutId}` : `/orders/${order.id}`}
          className={`${surface} grid gap-1 p-4`}
        >
          <span className="flex justify-between gap-3 font-bold">
            <span>Заказ №{order.id}</span>
            <span className="shrink-0">{money(order.total)}</span>
          </span>
          <span className="text-sm break-words">{order.shopName}</span>
          <span className="text-sm font-semibold text-brand">{statusText(order)}</span>
          <span className="text-xs text-muted">{when(order.createdAt)}</span>
        </Link>
      ))}
      {list.hasNextPage && (
        <BusyButton className={secondary} busy={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          Показать ещё
        </BusyButton>
      )}
    </div>
  )
}
