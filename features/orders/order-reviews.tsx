'use client'

import { reviewInputSchema, type BuyerOrder } from '@bozor/shared'
import { useState } from 'react'
import { BusyButton, UploadProgress } from '@/components/busy'
import { Stars } from '@/components/stars'
import { FormError } from '@/features/auth/auth-card'
import { field, primary, secondary, surface } from '@/lib/styles'
import { useUpload } from './api'
import { filesProblem, MediaList, MediaPicker, noFiles } from './media'

// Отзыв на каждый товар полученного заказа.
export function OrderReviews({ order }: { order: BuyerOrder }) {
  if (!order.canReview) return null
  return (
    <div className={`${surface} grid gap-4 p-5`}>
      <h2 className="text-lg font-bold">Отзывы</h2>
      {order.items.map((item) =>
        item.review ? (
          <div key={item.id} className="grid gap-1 text-sm">
            <p className="font-bold break-words">{item.title}</p>
            <Stars rating={item.review.rating} />
            {item.review.body && <p className="break-words whitespace-pre-line">{item.review.body}</p>}
            <MediaList files={item.review.files} />
            {item.review.hidden && <p className="text-danger">Отзыв скрыт администратором.</p>}
          </div>
        ) : (
          <ReviewForm key={item.id} orderId={order.id} itemId={item.id} title={item.title} />
        ),
      )}
    </div>
  )
}

function ReviewForm({ orderId, itemId, title }: { orderId: string; itemId: string; title: string }) {
  const send = useUpload(`/orders/${orderId}/items/${itemId}/review`)
  const [open, setOpen] = useState(false)
  const [rating, setRating] = useState(0)
  const [body, setBody] = useState('')
  const [files, setFiles] = useState(noFiles)
  const [invalid, setInvalid] = useState('')
  if (!open)
    return (
      <div className="grid gap-2">
        <p className="text-sm font-bold break-words">{title}</p>
        <button type="button" className={`${secondary} justify-self-start`} onClick={() => setOpen(true)}>
          Оставить отзыв
        </button>
      </div>
    )

  const submit = () => {
    const parsed = reviewInputSchema.safeParse({ rating, body })
    if (!parsed.success) return setInvalid(parsed.error.issues[0]?.message ?? '')
    const problem = filesProblem(files)
    setInvalid(problem)
    if (!problem) send.mutate({ data: parsed.data, files })
  }

  return (
    <form
      aria-label={`Отзыв: ${title}`}
      className="grid gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <p className="text-sm font-bold break-words">{title}</p>
      <div role="radiogroup" aria-label="Оценка" className="flex gap-1">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={rating === value}
            aria-label={`${value} из 5`}
            className="size-11 cursor-pointer text-3xl leading-none text-brand"
            onClick={() => {
              setRating(value)
              setInvalid('')
            }}
          >
            {value <= rating ? '★' : '☆'}
          </button>
        ))}
      </div>
      <label className="grid gap-1 text-sm font-semibold">
        Ваш отзыв (необязательно)
        <textarea rows={3} className={`${field} py-2`} value={body} onChange={(event) => setBody(event.target.value)} />
      </label>
      <MediaPicker
        files={files}
        locked={send.isPending}
        onChange={(next) => (setFiles(next), setInvalid(''))}
        hint="Нажмите, чтобы показать товар. Можно не добавлять."
      />
      <p className="text-sm text-muted">Отзыв с вашим именем увидят все.</p>
      {invalid && (
        <p role="alert" className="text-sm text-danger">
          {invalid}
        </p>
      )}
      <UploadProgress percent={send.percent} what="файлов" />
      <FormError error={send.error} retry={() => send.variables && send.mutate(send.variables)} />
      <BusyButton type="submit" className={primary} busy={send.isPending}>
        Отправить отзыв
      </BusyButton>
      <button type="button" className={secondary} onClick={() => setOpen(false)}>
        Отмена
      </button>
    </form>
  )
}
