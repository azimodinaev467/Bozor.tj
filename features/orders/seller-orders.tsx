'use client'

import { cancelSchema, type SellerOrder } from '@bozor/shared'
import dynamic from 'next/dynamic'
import { useState } from 'react'
import { BusyButton } from '@/components/busy'
import { Empty, LoadError, Loading } from '@/components/query-state'
import { Field, FormError } from '@/features/auth/auth-card'
import { OrderChat } from '@/features/chat/order-chat'
import { primary, secondary, surface } from '@/lib/styles'
import { useScan, useSellerAction, useSellerOrders } from './api'
import { ComplaintDetails } from './complaint'
import { statusText, when } from './format'
import { OrderLines } from './order-lines'

// Проверка на компьютере без камеры: картинка QR из файла. Только в режиме разработки —
// в боевой сборке условие ложно, и этот код в неё не попадает.
const QrFile = process.env.NODE_ENV === 'development' ? dynamic(() => import('./qr-file').then((module) => module.QrFile)) : null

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
        {QrFile && !camera && (
          <QrFile
            onFound={(token) => {
              scan.reset()
              scan.mutate(token)
            }}
          />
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
  const [asking, setAsking] = useState(false)
  const [value, setValue] = useState('')
  const [invalid, setInvalid] = useState<string>()
  const busy = (kind: string) => action.isPending && action.variables.kind === kind
  const ask = (next: boolean) => {
    setAsking(next)
    setValue('')
    setInvalid(undefined)
    action.reset()
  }

  const cancel = () => {
    const parsed = cancelSchema.safeParse({ reason: value })
    if (!parsed.success) return setInvalid(parsed.error.issues[0]?.message)
    setInvalid(undefined)
    action.mutate({ kind: 'cancel', ...parsed.data }, { onSuccess: () => ask(false) })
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
      {order.confirmDeadline && <OrderChat orderId={order.id} label="Написать покупателю" />}
      {order.complaint && <ComplaintDetails complaint={order.complaint} />}

      {!asking && <FormError error={action.error} />}

      {active && !asking && (
        <div className="flex flex-wrap gap-2">
          {order.status === 'paid' && (
            <BusyButton className={primary} busy={busy('confirm')} onClick={() => action.mutate({ kind: 'confirm' })}>
              Подтвердить
            </BusyButton>
          )}
          {order.status === 'processing' && order.deliveryType === 'delivery' && (
            <BusyButton className={primary} busy={busy('arrived')} onClick={() => action.mutate({ kind: 'arrived' })}>
              Я на месте
            </BusyButton>
          )}
          <button type="button" className={secondary} onClick={() => ask(true)}>
            {order.status === 'paid' ? 'Отклонить' : 'Отменить'}
          </button>
        </div>
      )}

      {active && asking && (
        <form
          className="grid gap-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            cancel()
          }}
        >
          <Field
            label="Причина отмены"
            autoComplete="off"
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              setInvalid(undefined)
            }}
            error={invalid}
            autoFocus
          />
          <p className="text-sm text-muted">Покупатель получит деньги назад, товар вернётся в остаток.</p>
          <FormError error={action.error} />
          <BusyButton type="submit" className={primary} busy={action.isPending}>
            Отменить заказ
          </BusyButton>
          <button type="button" className={secondary} onClick={() => ask(false)}>
            Назад
          </button>
        </form>
      )}
    </article>
  )
}
