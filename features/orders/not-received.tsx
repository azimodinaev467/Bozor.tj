'use client'

import { DISPUTE_DAYS, type BuyerOrder } from '@bozor/shared'
import { useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { BusyButton } from '@/components/busy'
import { FormError } from '@/features/auth/auth-card'
import { primary, secondary, surface } from '@/lib/styles'
import { useNotReceived } from './api'

// «Я не получил» после отметки о доставке. Из уведомления страница открывается сразу с вопросом.
export function NotReceived({ order }: { order: BuyerOrder }) {
  const send = useNotReceived(order.id)
  const [asking, setAsking] = useState(useSearchParams().has('dispute'))
  if (order.disputed)
    return (
      <p role="status" className={`${surface} p-5 font-bold`}>
        Жалоба отправлена администратору. Выплата продавцу за этот заказ заморожена.
      </p>
    )
  if (!order.canDispute) return null
  if (!asking)
    return (
      <div className={`${surface} grid gap-2 p-5`}>
        <p className="text-sm">Заказ отмечен полученным. Если товара у вас нет, сообщите в течение {DISPUTE_DAYS} дней после отметки.</p>
        <button type="button" className={`${secondary} justify-self-start`} onClick={() => setAsking(true)}>
          Я не получил
        </button>
      </div>
    )
  return (
    <div className={`${surface} grid gap-3 p-5`}>
      <p className="font-bold">Вы не получили этот заказ?</p>
      <p className="text-sm text-muted">Администратор проверит, а выплата продавцу за этот заказ заморозится.</p>
      <FormError error={send.error} retry={() => send.mutate()} />
      <BusyButton className={primary} busy={send.isPending} onClick={() => send.mutate()}>
        Да, я не получил
      </BusyButton>
      <button type="button" className={secondary} onClick={() => setAsking(false)}>
        Назад
      </button>
    </div>
  )
}
