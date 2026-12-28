'use client'

import { settingsSchema, type AdminPayout } from '@bozor/shared'
import { useState } from 'react'
import { BusyButton } from '@/components/busy'
import { Empty, LoadError, Loading } from '@/components/query-state'
import { FormError } from '@/features/auth/auth-card'
import { money } from '@/lib/format'
import { field, primary, secondary, surface } from '@/lib/styles'
import { useAdminPayouts, usePay, useSaveSettings, useSettings } from './api'
import { Sums } from './balance'

export function AdminPayouts() {
  const list = useAdminPayouts()
  const settings = useSettings()
  const items = list.data?.pages.flatMap((page) => page.items) ?? []
  return (
    <div className="grid gap-4">
      {settings.data && <HoldDays current={settings.data.holdDays} />}
      <p className="text-sm text-muted">
        Тестовый режим: деньги вы переводите сами, здесь только отметка о выплате. Отменить отметку нельзя.
      </p>
      {!list.data ? (
        list.isError ? (
          <LoadError error={list.error} retry={() => list.refetch()} />
        ) : (
          <Loading />
        )
      ) : !items.length ? (
        <Empty>Полученных заказов пока нет.</Empty>
      ) : (
        items.map((item) => <PayoutCard key={item.shopId} item={item} />)
      )}
      {list.hasNextPage && (
        <BusyButton className={secondary} busy={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          Показать ещё
        </BusyButton>
      )}
    </div>
  )
}

function HoldDays({ current }: { current: number }) {
  const save = useSaveSettings()
  const [value, setValue] = useState(String(current))
  const [invalid, setInvalid] = useState('')
  return (
    <form
      className={`${surface} grid gap-3 p-4`}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const parsed = settingsSchema.safeParse({ holdDays: Number(value) })
        if (!parsed.success) return setInvalid(parsed.error.issues[0]?.message ?? '')
        setInvalid('')
        save.mutate(parsed.data)
      }}
    >
      <label className="grid gap-1 text-sm font-semibold">
        Срок жалобы и выплаты, дней после получения
        <input
          className={field}
          inputMode="numeric"
          value={value}
          onChange={(event) => {
            setValue(event.target.value)
            setInvalid('')
            save.reset()
          }}
        />
      </label>
      <p className="text-sm text-muted">Новый срок действует для заказов, полученных после изменения.</p>
      {invalid && (
        <p role="alert" className="text-sm text-danger">
          {invalid}
        </p>
      )}
      <FormError error={save.error} />
      {save.isSuccess && (
        <p role="status" className="text-sm font-bold">
          Сохранено
        </p>
      )}
      <BusyButton type="submit" className={`${primary} justify-self-start`} busy={save.isPending}>
        Сохранить срок
      </BusyButton>
    </form>
  )
}

function PayoutCard({ item }: { item: AdminPayout }) {
  const pay = usePay(item.shopId)
  const [asking, setAsking] = useState(false)
  return (
    <article aria-label={`Выплата: ${item.shopName}`} className={`${surface} grid gap-3 p-4`}>
      <div className="text-sm break-words">
        <h2 className="text-base font-extrabold">{item.shopName}</h2>
        <p>
          {item.ownerName}, <a href={`tel:+${item.ownerPhone}`}>+{item.ownerPhone}</a>
        </p>
      </div>
      <Sums sums={item} />
      <FormError error={pay.error} />
      {item.available > 0 &&
        (asking ? (
          <div className="grid gap-2">
            <p className="font-bold">Вы перевели магазину {money(item.available)}?</p>
            <BusyButton
              className={primary}
              busy={pay.isPending}
              onClick={() => pay.mutate(item.available, { onSettled: () => setAsking(false) })}
            >
              Да, отметить выплату
            </BusyButton>
            <button type="button" className={secondary} onClick={() => setAsking(false)}>
              Назад
            </button>
          </div>
        ) : (
          <button type="button" className={`${secondary} justify-self-start`} onClick={() => setAsking(true)}>
            Отметить выплаченным
          </button>
        ))}
    </article>
  )
}
