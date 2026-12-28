'use client'

import { money } from '@/lib/format'
import { LoadError, Loading } from '@/components/query-state'
import { surface } from '@/lib/styles'
import { useBalance } from './api'

export function Sums({ sums }: { sums: { waiting: number; frozen: number; available: number; paid: number } }) {
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
      <dt>Доступно к выплате</dt>
      <dd className="text-right font-bold">{money(sums.available)}</dd>
      <dt>Ждёт окончания срока жалобы</dt>
      <dd className="text-right">{money(sums.waiting)}</dd>
      <dt>Заморожено по жалобам</dt>
      <dd className="text-right">{money(sums.frozen)}</dd>
      <dt>Уже выплачено</dt>
      <dd className="text-right">{money(sums.paid)}</dd>
    </dl>
  )
}

export function Balance() {
  const balance = useBalance()
  return (
    <div className={`${surface} grid gap-3 p-5`}>
      <h2 className="text-lg font-bold">Деньги за заказы</h2>
      {balance.data ? (
        <>
          <Sums sums={balance.data} />
          <p className="text-sm text-muted">
            Деньги становятся доступны через {balance.data.holdDays} дн. после получения заказа. Выплату переводит администратор.
          </p>
        </>
      ) : balance.isError ? (
        <LoadError error={balance.error} retry={() => balance.refetch()} />
      ) : (
        <Loading />
      )}
    </div>
  )
}
