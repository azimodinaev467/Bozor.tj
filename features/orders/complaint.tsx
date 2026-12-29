'use client'

import { complaintInputSchema, type BuyerOrder, type OrderComplaint } from '@bozor/shared'
import { useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { BusyButton, UploadProgress } from '@/components/busy'
import { FormError } from '@/features/auth/auth-card'
import { money } from '@/lib/format'
import { field, primary, secondary, surface } from '@/lib/styles'
import { useNotReceived, useUpload } from './api'
import { when } from './format'
import { filesProblem, hasFiles, MediaList, MediaPicker, noFiles } from './media'

// Жалоба и решение по ней: одинаково видят покупатель и продавец.
export function ComplaintDetails({ complaint }: { complaint: OrderComplaint }) {
  return (
    <div className="grid gap-2 text-sm">
      <p className="font-bold">
        {complaint.status === 'open'
          ? 'Жалоба на рассмотрении, выплата по заказу заморожена'
          : complaint.status === 'rejected'
            ? 'Жалоба отклонена'
            : `Возврат по жалобе: ${money(complaint.refundAmount ?? 0)}`}
      </p>
      <p className="break-words whitespace-pre-line">
        {complaint.item && `${complaint.item}: `}
        {complaint.reason}
      </p>
      <MediaList files={complaint.files} />
      {complaint.note && <p className="break-words">Решение администратора: {complaint.note}</p>}
    </div>
  )
}

type Mode = 'not_received' | 'problem' | null

export function Complaint({ order }: { order: BuyerOrder }) {
  // Из уведомления страница открывается сразу с вопросом «не получили?».
  const [mode, setMode] = useState<Mode>(useSearchParams().has('dispute') ? 'not_received' : null)
  if (order.complaint)
    return (
      <div role="status" className={`${surface} p-5`}>
        <ComplaintDetails complaint={order.complaint} />
      </div>
    )
  if (!order.canComplain || !order.complainUntil) return null
  if (mode === 'not_received') return <NotReceived orderId={order.id} back={() => setMode(null)} />
  if (mode === 'problem') return <Problem order={order} back={() => setMode(null)} />
  return (
    <div className={`${surface} grid gap-3 p-5`}>
      <p className="text-sm">Что-то не так? Сообщить можно до {when(order.complainUntil)}.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={secondary} onClick={() => setMode('not_received')}>
          Я не получил
        </button>
        <button type="button" className={secondary} onClick={() => setMode('problem')}>
          Пожаловаться на товар
        </button>
      </div>
    </div>
  )
}

function NotReceived({ orderId, back }: { orderId: string; back: () => void }) {
  const send = useNotReceived(orderId)
  return (
    <div className={`${surface} grid gap-3 p-5`}>
      <p className="font-bold">Вы не получили этот заказ?</p>
      <p className="text-sm text-muted">Администратор проверит, а выплата продавцу за этот заказ заморозится.</p>
      <FormError error={send.error} retry={() => send.mutate()} />
      <BusyButton className={primary} busy={send.isPending} onClick={() => send.mutate()}>
        Да, я не получил
      </BusyButton>
      <button type="button" className={secondary} onClick={back}>
        Назад
      </button>
    </div>
  )
}

function Problem({ order, back }: { order: BuyerOrder; back: () => void }) {
  const send = useUpload(`/orders/${order.id}/complaint`)
  const [itemId, setItemId] = useState(order.items.length === 1 ? (order.items[0]?.id ?? '') : '')
  const [reason, setReason] = useState('')
  const [files, setFiles] = useState(noFiles)
  const [invalid, setInvalid] = useState('')

  const submit = () => {
    const parsed = complaintInputSchema.safeParse({ itemId: itemId || null, reason })
    if (!parsed.success) return setInvalid(parsed.error.issues[0]?.message ?? '')
    const problem = hasFiles(files) ? filesProblem(files) : 'Приложите фото или видео'
    setInvalid(problem)
    if (!problem) send.mutate({ data: parsed.data, files })
  }

  return (
    <form
      className={`${surface} grid gap-3 p-5`}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <h2 className="text-lg font-bold">Жалоба на товар</h2>
      {order.items.length > 1 && (
        <label className="grid gap-1 text-sm font-semibold">
          Что не так
          <select className={field} value={itemId} onChange={(event) => setItemId(event.target.value)}>
            <option value="">Весь заказ</option>
            {order.items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="grid gap-1 text-sm font-semibold">
        Опишите проблему
        <textarea
          rows={4}
          className={`${field} py-2`}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value)
            setInvalid('')
          }}
        />
      </label>
      <MediaPicker
        files={files}
        locked={send.isPending}
        onChange={(next) => (setFiles(next), setInvalid(''))}
        hint="Нажмите, чтобы показать, что случилось."
      />
      <p className="text-sm text-muted">Нужно фото или видео. Их увидят только вы, магазин и администратор.</p>
      {invalid && (
        <p role="alert" className="text-sm text-danger">
          {invalid}
        </p>
      )}
      <UploadProgress percent={send.percent} what="файлов" />
      <FormError error={send.error} retry={() => send.variables && send.mutate(send.variables)} />
      <BusyButton type="submit" className={primary} busy={send.isPending}>
        Отправить жалобу
      </BusyButton>
      <button type="button" className={secondary} onClick={back}>
        Назад
      </button>
    </form>
  )
}
