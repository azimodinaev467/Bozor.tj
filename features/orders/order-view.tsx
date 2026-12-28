'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useState } from 'react'
import { BusyButton } from '@/components/busy'
import { LoadError } from '@/components/query-state'
import { ListSkeleton } from '@/components/skeleton'
import { FormError } from '@/features/auth/auth-card'
import { OrderChat } from '@/features/chat/order-chat'
import { PushReminder } from '@/features/push/push-reminder'
import { secondary, surface } from '@/lib/styles'
import { useCancelOrder, useOrder } from './api'
import { statusText, when } from './format'
import { OrderLines } from './order-lines'
import { Complaint } from './complaint'
import { OrderReviews } from './order-reviews'
import { Receipt } from './receipt'

export function OrderView() {
  const id = encodeURIComponent(useParams<{ id: string }>().id)
  const found = useOrder(id)
  const cancel = useCancelOrder(id)
  const [asking, setAsking] = useState(false)
  const order = found.data
  if (!order) return found.isError ? <LoadError error={found.error} retry={() => found.refetch()} /> : <ListSkeleton />
  const open = order.status === 'paid' || order.status === 'processing'
  return (
    <div className="grid gap-3">
      <div className={`${surface} grid gap-1 p-5`} role="status">
        <p className="text-lg font-extrabold text-brand">{statusText(order)}</p>
        {order.status === 'paid' && order.confirmDeadline && (
          <p className="text-sm text-muted">Магазин должен подтвердить до {when(order.confirmDeadline)}, иначе деньги вернутся.</p>
        )}
        {order.status === 'processing' && order.deliverDeadline && (
          <p className="text-sm text-muted">
            {order.deliveryType === 'delivery' ? 'Доставят' : 'Заберите'} до {when(order.deliverDeadline)}.
          </p>
        )}
        {order.status === 'processing' && order.arrivedAt && <p className="text-sm font-bold">Курьер на месте: {when(order.arrivedAt)}</p>}
        {order.cancelReason && <p className="text-sm break-words">Причина: {order.cancelReason}</p>}
      </div>

      {order.qrAvailable && <Receipt orderId={id} />}
      <Complaint order={order} />

      <div className={`${surface} grid gap-3 p-5`}>
        <div className="grid gap-1 text-sm">
          <Link href={`/shop/${order.shopSlug}`} className="font-bold break-words text-brand underline">
            {order.shopName}
          </Link>
          <a href={`tel:+${order.shopPhone}`}>+{order.shopPhone}</a>
          {order.deliveryType === 'pickup' && <p className="break-words">Забрать: {order.shopAddress}</p>}
        </div>
        <OrderLines order={order} />
        {order.confirmDeadline && <OrderChat orderId={order.id} label="Написать продавцу" />}
        <Link href={`/chats/new?order=${order.id}`} className="justify-self-start text-sm font-semibold text-brand underline">
          Поддержка по заказу
        </Link>
      </div>

      <OrderReviews order={order} />

      {order.status === 'paid' &&
        (asking ? (
          <div className={`${surface} grid gap-3 p-5`}>
            <p className="font-bold">Отменить заказ и вернуть деньги?</p>
            <FormError error={cancel.error} retry={() => cancel.mutate()} />
            <BusyButton className={secondary} busy={cancel.isPending} onClick={() => cancel.mutate()}>
              Да, отменить
            </BusyButton>
            <button type="button" className={secondary} onClick={() => setAsking(false)}>
              Оставить заказ
            </button>
          </div>
        ) : (
          <button type="button" className={`${secondary} justify-self-start`} onClick={() => setAsking(true)}>
            Отменить заказ
          </button>
        ))}

      {open && <PushReminder />}
    </div>
  )
}
