'use client'

import { cancelSchema, type AdminOrder } from '@bozor/shared'
import { useState } from 'react'
import { BusyButton } from '@/components/busy'
import { Empty, LoadError, Loading } from '@/components/query-state'
import { Field, FormError } from '@/features/auth/auth-card'
import { primary, secondary, surface } from '@/lib/styles'
import { useAdminDeliver, useAdminOrders } from './api'
import { when } from './format'
import { OrderLines } from './order-lines'

// Заказы, ждущие получения. Отметить доставку здесь нужно, только если QR отсканировать нельзя.
export function AdminOrders() {
  const [number, setNumber] = useState('')
  const [done, setDone] = useState<string>()
  const list = useAdminOrders(number)
  const orders = list.data?.pages.flatMap((page) => page.items) ?? []
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted">
        Здесь подтверждённые и ещё не полученные заказы. Обычно доставку отмечает продавец, сканируя QR покупателя.
      </p>
      <Field
        label="Номер заказа"
        inputMode="numeric"
        value={number}
        onChange={(event) => setNumber(event.target.value.replace(/\D/g, '').slice(0, 18))}
      />
      {done && (
        <p role="status" className="font-bold">
          Заказ №{done} отмечен доставленным.
        </p>
      )}
      {!list.data ? (
        list.isError ? (
          <LoadError error={list.error} retry={() => list.refetch()} />
        ) : (
          <Loading />
        )
      ) : !orders.length ? (
        <Empty>{number ? 'Такого заказа среди ждущих получения нет.' : 'Заказов, ждущих получения, нет.'}</Empty>
      ) : (
        orders.map((order) => <AdminOrderCard key={order.id} order={order} onDone={() => setDone(order.id)} />)
      )}
      {list.hasNextPage && (
        <BusyButton className={secondary} busy={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          Показать ещё
        </BusyButton>
      )}
    </div>
  )
}

function AdminOrderCard({ order, onDone }: { order: AdminOrder; onDone: () => void }) {
  const deliver = useAdminDeliver(order.id)
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const [invalid, setInvalid] = useState<string>()
  const send = () => {
    const parsed = cancelSchema.safeParse({ reason })
    if (!parsed.success) return setInvalid(parsed.error.issues[0]?.message)
    setInvalid(undefined)
    // Список обновится и уберёт эту карточку, поэтому об успехе сообщаем выше.
    void deliver.mutateAsync(parsed.data.reason).then(onDone, () => undefined)
  }
  return (
    <article aria-label={`Заказ №${order.id}`} className={`${surface} grid gap-3 p-4`}>
      <h2 className="font-extrabold">Заказ №{order.id}</h2>
      <div className="grid gap-1 text-sm">
        <p className="break-words">
          Магазин: {order.shopName}, <a href={`tel:+${order.shopPhone}`}>+{order.shopPhone}</a>
        </p>
        <p className="break-words">
          Покупатель: {order.contact.name}, <a href={`tel:+${order.contact.phone}`}>+{order.contact.phone}</a>
        </p>
        {order.contact.address && <p className="break-words">{order.contact.address}</p>}
        <p className="text-muted">Оформлен {when(order.createdAt)}</p>
      </div>
      <OrderLines order={order} />
      {asking ? (
        <form
          className="grid gap-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            send()
          }}
        >
          <Field
            label="Почему без QR (пишется в журнал)"
            autoComplete="off"
            value={reason}
            onChange={(event) => {
              setReason(event.target.value)
              setInvalid(undefined)
            }}
            error={invalid}
            autoFocus
          />
          <p className="text-sm text-muted">Заказ станет «Доставлен и получен». Отменить это нельзя.</p>
          <FormError error={deliver.error} />
          <BusyButton type="submit" className={primary} busy={deliver.isPending}>
            Отметить доставленным
          </BusyButton>
          <button type="button" className={secondary} onClick={() => setAsking(false)}>
            Назад
          </button>
        </form>
      ) : (
        <button type="button" className={`${secondary} justify-self-start`} onClick={() => setAsking(true)}>
          Доставлен без QR
        </button>
      )}
    </article>
  )
}
