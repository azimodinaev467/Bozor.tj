'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { BusyButton } from '@/components/busy'
import { LoadError } from '@/components/query-state'
import { ListSkeleton } from '@/components/skeleton'
import { FormError } from '@/features/auth/auth-card'
import { PushReminder } from '@/features/push/push-reminder'
import { money } from '@/lib/format'
import { primary, secondary, surface } from '@/lib/styles'
import { usePayment, useTestPay } from './api'
import { when } from './format'

export function PaymentView() {
  const id = encodeURIComponent(useParams<{ id: string }>().id)
  const payment = usePayment(id)
  const pay = useTestPay(id)
  if (!payment.data) return payment.isError ? <LoadError error={payment.error} retry={() => payment.refetch()} /> : <ListSkeleton />
  const { status, total, expiresAt, test } = payment.data

  if (status === 'pending')
    return (
      <div className={`${surface} grid gap-3 p-5`}>
        {test && (
          <p className="rounded-2xl border border-dashed border-ink p-3 text-sm font-bold">
            Тестовая оплата. Деньги не списываются: настоящая оплата ещё не подключена.
          </p>
        )}
        <p className="text-xl font-extrabold">К оплате: {money(total)}</p>
        <p className="text-sm text-muted">Товар отложен для вас до {when(expiresAt)}.</p>
        <FormError error={pay.error} />
        {test ? (
          <>
            <BusyButton className={primary} busy={pay.isPending && pay.variables} disabled={pay.isPending} onClick={() => pay.mutate(true)}>
              Оплатить (тест)
            </BusyButton>
            <BusyButton
              className={secondary}
              busy={pay.isPending && !pay.variables}
              disabled={pay.isPending}
              onClick={() => pay.mutate(false)}
            >
              Отказаться от оплаты (тест)
            </BusyButton>
          </>
        ) : (
          <p className="text-sm">Ждём подтверждения оплаты…</p>
        )}
      </div>
    )

  const result = {
    paid: ['Оплата прошла', 'Магазин должен подтвердить заказ в течение 24 часов. Иначе деньги вернутся.'],
    expired: ['Заказ не оплачен', 'Товар остался в корзине. Можно оформить заказ заново.'],
    refund_required: ['Деньги возвращаются', 'Оплата пришла поздно, а товара уже нет.'],
    refunded: ['Деньги возвращены', 'Заказ отменён.'],
  }[status]
  return (
    <div className="grid gap-3">
      <div className={`${surface} grid gap-3 p-5`} role="status">
        <p className="text-xl font-extrabold">{result[0]}</p>
        <p className="text-sm text-muted">{result[1]}</p>
        <Link href={status === 'expired' ? '/cart' : '/orders'} className={primary}>
          {status === 'expired' ? 'В корзину' : 'Мои заказы'}
        </Link>
      </div>
      {status === 'paid' && <PushReminder />}
    </div>
  )
}
