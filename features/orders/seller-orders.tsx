'use client'

import { cancelSchema, deliverByCodeSchema, type SellerOrder } from '@bozor/shared'
import dynamic from 'next/dynamic'
import { useState } from 'react'
import { BusyButton } from '@/components/busy'
import { Empty, LoadError, Loading } from '@/components/query-state'
import { Field, FormError } from '@/features/auth/auth-card'
import { primary, secondary, surface } from '@/lib/styles'
import { useScan, useSellerAction, useSellerOrders } from './api'
import { statusText, when } from './format'
import { OrderLines } from './order-lines'

// Распознавание QR загружается, только когда камеру действительно открыли.
const Scanner = dynamic(() => import('./scanner').then((module) => module.Scanner), { ssr: false, loading: () => <Loading /> })

export function SellerOrders() {
  const list = useSellerOrders()
  const scan = useScan()
  const [camera, setCamera] = useState(false)
  const orders = list.data?.pages.flatMap((page) => page.items) ?? []
  return (
    <div className="grid gap-4">
      <div className={`${surface} grid gap-3 p-4`}>
        {camera ? (
          <Scanner
            onClose={() => setCamera(false)}
            onFound={(token) => {
              setCamera(false)
              scan.mutate(token)
            }}
          />
        ) : (
          <BusyButton
            type="button"
            className={primary}
            busy={scan.isPending}
            onClick={() => {
              scan.reset()
              setCamera(true)
            }}
          >
            Сканировать QR
          </BusyButton>
        )}
        {scan.data && (
          <p role="status" className="font-bold">
            Заказ №{scan.data.orderId} доставлен.
          </p>
        )}
        <FormError error={scan.error} />
      </div>

      {!list.data ? (
        list.isError ? (
          <LoadError error={list.error} retry={() => list.refetch()} />
        ) : (
          <Loading />
        )
      ) : !orders.length ? (
        <Empty>Заказов пока нет.</Empty>
      ) : (
        orders.map((order) => <SellerOrderCard key={order.id} order={order} />)
      )}
      {list.hasNextPage && (
        <BusyButton className={secondary} busy={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          Показать ещё
        </BusyButton>
      )}
    </div>
  )
}

function SellerOrderCard({ order }: { order: SellerOrder }) {
  const action = useSellerAction(order.id)
  const [form, setForm] = useState<'cancel' | 'code' | null>(null)
  const [value, setValue] = useState('')
  const [invalid, setInvalid] = useState<string>()
  const busy = (kind: string) => action.isPending && action.variables.kind === kind
  const open = (next: 'cancel' | 'code' | null) => {
    setForm(next)
    setValue('')
    setInvalid(undefined)
    action.reset()
  }

  const send = () => {
    const parsed = form === 'code' ? deliverByCodeSchema.safeParse({ code: value.trim() }) : cancelSchema.safeParse({ reason: value })
    if (!parsed.success) return setInvalid(parsed.error.issues[0]?.message)
    setInvalid(undefined)
    action.mutate('code' in parsed.data ? { kind: 'deliver', ...parsed.data } : { kind: 'cancel', ...parsed.data }, {
      onSuccess: () => open(null),
    })
  }

  const active = order.status === 'paid' || order.status === 'processing'
  return (
    <article aria-label={`Заказ №${order.id}`} className={`${surface} grid gap-3 p-4`}>
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-extrabold">Заказ №{order.id}</h2>
        <span className="text-sm font-semibold text-brand">{statusText(order)}</span>
      </div>
      <div className="grid gap-1 text-sm">
        <p className="break-words">
          {order.contact.name}, <a href={`tel:+${order.contact.phone}`}>+{order.contact.phone}</a>
        </p>
        {order.contact.address && <p className="break-words">{order.contact.address}</p>}
        <p className="text-muted">{when(order.createdAt)}</p>
        {order.status === 'paid' && order.confirmDeadline && <p className="font-bold">Подтвердите до {when(order.confirmDeadline)}</p>}
        {order.status === 'processing' && order.deliverDeadline && <p>Доставьте до {when(order.deliverDeadline)}</p>}
        {order.cancelReason && <p className="break-words">Причина: {order.cancelReason}</p>}
      </div>
      <OrderLines order={order} />

      {form === null && <FormError error={action.error} />}

      {active && form === null && (
        <div className="flex flex-wrap gap-2">
          {order.status === 'paid' && (
            <BusyButton className={primary} busy={busy('confirm')} onClick={() => action.mutate({ kind: 'confirm' })}>
              Подтвердить
            </BusyButton>
          )}
          {order.status === 'processing' && (
            <>
              {order.deliveryType === 'delivery' && (
                <BusyButton className={primary} busy={busy('arrived')} onClick={() => action.mutate({ kind: 'arrived' })}>
                  Я на месте
                </BusyButton>
              )}
              {order.codeTriesLeft > 0 ? (
                <button type="button" className={secondary} onClick={() => open('code')}>
                  Ввести код
                </button>
              ) : (
                <p className="self-center text-sm text-danger">Попытки кода закончились. Отсканируйте QR.</p>
              )}
            </>
          )}
          <button type="button" className={secondary} onClick={() => open('cancel')}>
            {order.status === 'paid' ? 'Отклонить' : 'Отменить'}
          </button>
        </div>
      )}

      {active && form !== null && (
        <form
          className="grid gap-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            send()
          }}
        >
          <Field
            label={form === 'code' ? 'Код покупателя (6 цифр)' : 'Причина отмены'}
            inputMode={form === 'code' ? 'numeric' : 'text'}
            autoComplete="off"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            error={invalid}
            autoFocus
          />
          {form === 'cancel' && <p className="text-sm text-muted">Покупатель получит деньги назад, товар вернётся в остаток.</p>}
          <FormError error={action.error} />
          <BusyButton type="submit" className={primary} busy={action.isPending}>
            {form === 'code' ? 'Подтвердить доставку' : 'Отменить заказ'}
          </BusyButton>
          <button type="button" className={secondary} onClick={() => open(null)}>
            Назад
          </button>
        </form>
      )}
    </article>
  )
}
