'use client'

import { decisionSchema, type Complaint, type DecisionInput } from '@bozor/shared'
import { useState } from 'react'
import { BusyButton } from '@/components/busy'
import { Empty, LoadError, Loading } from '@/components/query-state'
import { FormError } from '@/features/auth/auth-card'
import { Thread } from '@/features/chat/thread'
import { BlockShop } from '@/features/sellers/block-shop'
import { money } from '@/lib/format'
import { field, primary, secondary, surface } from '@/lib/styles'
import { useComplaints, useDecide } from './api'
import { when } from './format'
import { MediaList } from './media'

// Жалобы покупателей. Пока жалоба открыта, выплата по заказу заморожена.
export function AdminComplaints() {
  const list = useComplaints()
  if (list.isPending) return <Loading />
  if (list.isError) return <LoadError error={list.error} retry={() => list.refetch()} />
  const items = list.data.pages.flatMap((page) => page.items)
  if (!items.length) return <Empty>Жалоб нет.</Empty>
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted">Пока жалоба не решена, выплата продавцу по этому заказу заморожена.</p>
      {items.map((item) => (
        <ComplaintCard key={item.id} item={item} />
      ))}
      {list.hasNextPage && (
        <BusyButton className={secondary} busy={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          Показать ещё
        </BusyButton>
      )}
    </div>
  )
}

// Решение окончательное, поэтому сначала показываем сумму и просим подтвердить.
function Decision({ item }: { item: Complaint }) {
  const decide = useDecide(item.id)
  const [decision, setDecision] = useState<DecisionInput['decision'] | ''>('')
  const [percent, setPercent] = useState('')
  const [note, setNote] = useState('')
  const [invalid, setInvalid] = useState('')
  const [confirm, setConfirm] = useState<DecisionInput>()
  const amountOf = (input: DecisionInput) =>
    input.decision === 'reject' ? 0 : input.decision === 'full' ? item.total : Math.round(item.base * (input.percent ?? 0)) / 100
  const edit = (change: () => void) => {
    change()
    setInvalid('')
    setConfirm(undefined)
  }

  return (
    <form
      aria-label={`Решение по заказу №${item.orderId}`}
      className="grid gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!decision) return setInvalid('Выберите решение')
        const parsed = decisionSchema.safeParse({ decision, note, ...(decision === 'percent' ? { percent: Number(percent) } : {}) })
        if (!parsed.success) return setInvalid(parsed.error.issues[0]?.message ?? '')
        setConfirm(parsed.data)
      }}
    >
      <label className="grid gap-1 text-sm font-semibold">
        Решение
        <select className={field} value={decision} onChange={(e) => edit(() => setDecision(e.target.value as typeof decision))}>
          <option value="">Выберите</option>
          <option value="reject">Отказать</option>
          <option value="full">Вернуть всё: {money(item.total)}</option>
          <option value="percent">Вернуть часть цены товара ({money(item.base)})</option>
        </select>
      </label>
      {decision === 'percent' && (
        <label className="grid gap-1 text-sm font-semibold">
          Сколько процентов (1–100)
          <input className={field} inputMode="numeric" value={percent} onChange={(e) => edit(() => setPercent(e.target.value))} />
        </label>
      )}
      <label className="grid gap-1 text-sm font-semibold">
        Пояснение (увидят покупатель и магазин)
        <input className={field} value={note} onChange={(e) => edit(() => setNote(e.target.value))} />
      </label>
      {invalid && (
        <p role="alert" className="text-sm text-danger">
          {invalid}
        </p>
      )}
      <FormError error={decide.error} />
      {confirm ? (
        <>
          <p className="font-bold">
            {confirm.decision === 'reject'
              ? 'Отказать и разморозить выплату?'
              : `Вернуть покупателю ${money(amountOf(confirm))} и вычесть из выплаты?`}{' '}
            Изменить решение будет нельзя.
          </p>
          <BusyButton type="button" className={primary} busy={decide.isPending} onClick={() => decide.mutate(confirm)}>
            Да, подтверждаю
          </BusyButton>
          <button type="button" className={secondary} onClick={() => setConfirm(undefined)}>
            Назад
          </button>
        </>
      ) : (
        <button type="submit" className={`${primary} justify-self-start`}>
          Принять решение
        </button>
      )}
    </form>
  )
}

// Переписка открывается только по кнопке: читать её без нужды незачем.
function Correspondence({ id }: { id: string }) {
  const [shown, setShown] = useState(false)
  return (
    <div className="grid gap-3">
      <button type="button" className={`${secondary} justify-self-start`} aria-expanded={shown} onClick={() => setShown(!shown)}>
        {shown ? 'Скрыть переписку' : 'Переписка по заказу'}
      </button>
      {shown && <Thread id={id} />}
    </div>
  )
}

function ComplaintCard({ item }: { item: Complaint }) {
  return (
    <article aria-label={`Жалоба по заказу №${item.orderId}`} className={`${surface} grid gap-3 p-4`}>
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-extrabold">
          Заказ №{item.orderId} · {money(item.total)}
        </h2>
        <span className="text-sm text-muted">{when(item.createdAt)}</span>
      </div>
      <div className="grid gap-1 text-sm break-words">
        <p>
          Покупатель: {item.buyerName}, <a href={`tel:+${item.buyerPhone}`}>+{item.buyerPhone}</a>
        </p>
        <p>
          Магазин: {item.shopName}, <a href={`tel:+${item.shopPhone}`}>+{item.shopPhone}</a>
        </p>
        <p className="font-bold text-danger">
          Жалоб на магазин: {item.shopComplaints}
          {item.shopBlocked && ' · магазин заблокирован'}
        </p>
        {item.delivered && (
          <p>
            {item.delivered.byAdmin ? 'Доставку без QR отметил' : 'QR отсканировал'}: {item.delivered.name}, +{item.delivered.phone},{' '}
            {when(item.delivered.at)}
          </p>
        )}
        {item.rejectedScans > 0 && <p>Отклонённых сканирований: {item.rejectedScans}</p>}
      </div>
      <div className="grid gap-2 text-sm">
        <p className="font-bold">{item.kind === 'not_received' ? 'Покупатель не получил заказ' : 'Проблема с товаром'}</p>
        {item.kind === 'problem' && (
          <p className="break-words whitespace-pre-line">
            {item.item ?? 'Весь заказ'}: {item.reason}
          </p>
        )}
        <MediaList files={item.files} />
      </div>
      {item.conversationId && <Correspondence id={item.conversationId} />}
      {item.status === 'open' ? (
        <Decision item={item} />
      ) : (
        <p className="text-sm font-bold break-words">
          {item.status === 'rejected' ? 'Отказано' : `Возврат ${money(item.refundAmount ?? 0)}`}. {item.note}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <BlockShop shopId={item.shopId} name={item.shopName} blocked={item.shopBlocked} />
      </div>
    </article>
  )
}
