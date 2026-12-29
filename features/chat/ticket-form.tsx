'use client'

import { MESSAGE_MAX, createdSchema, ticketInputSchema, ticketTopics, topicNames, type TicketTopic } from '@bozor/shared'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { BusyButton, UploadProgress } from '@/components/busy'
import { money } from '@/lib/format'
import { FormError } from '@/features/auth/auth-card'
import { filesProblem, MediaPicker, noFiles } from '@/features/orders/media'
import { field, primary, secondary, surface } from '@/lib/styles'
import { useNewTicket, useTicketOrders } from './api'

export function TicketForm() {
  const router = useRouter()
  const chosen = useSearchParams().get('order') ?? ''
  const orders = useTicketOrders()
  const send = useNewTicket()
  const [topic, setTopic] = useState<TicketTopic | ''>(chosen ? 'order' : '')
  const [orderId, setOrderId] = useState(chosen)
  const [body, setBody] = useState('')
  const [files, setFiles] = useState(noFiles)
  const [key] = useState(() => crypto.randomUUID())
  const [problem, setProblem] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const data = { key, topic, orderId: orderId || null, body }
    const parsed = ticketInputSchema.safeParse(data)
    const wrong = !topic ? 'Выберите тему' : parsed.success ? filesProblem(files) : (parsed.error.issues[0]?.message ?? 'Проверьте поля')
    setProblem(wrong)
    if (wrong || !parsed.success || send.isPending) return
    send.mutate({ data: parsed.data, files }, { onSuccess: (made) => router.replace(`/chats/${createdSchema.parse(made).id}`) })
  }

  return (
    <form onSubmit={submit} className={`${surface} mx-auto grid max-w-xl gap-3 p-5`} aria-label="Обращение в поддержку">
      <label className="grid gap-1 text-sm font-semibold">
        Тема
        <select className={field} value={topic} onChange={(event) => setTopic(event.target.value as TicketTopic | '')}>
          <option value="">Выберите тему</option>
          {ticketTopics.map((value) => (
            <option key={value} value={value}>
              {topicNames[value]}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold">
        Заказ (необязательно)
        <select className={field} value={orderId} onChange={(event) => setOrderId(event.target.value)}>
          <option value="">Без заказа</option>
          {orders.data?.map((order) => (
            <option key={order.id} value={order.id}>
              №{order.id} · {order.side === 'sale' ? 'продажа' : order.shopName} · {money(order.total)}
            </option>
          ))}
        </select>
      </label>
      <FormError error={orders.error} retry={() => void orders.refetch()} />
      <label className="grid gap-1 text-sm font-semibold">
        Что случилось
        <textarea
          className={`${field} py-2`}
          rows={4}
          maxLength={MESSAGE_MAX}
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
      </label>
      <MediaPicker files={files} onChange={setFiles} locked={send.isPending} />
      <UploadProgress percent={send.percent} what="файлов" />
      {problem && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {problem}
        </p>
      )}
      <FormError error={send.error} retry={() => send.variables && send.mutate(send.variables)} />
      <BusyButton type="submit" className={primary} busy={send.isPending}>
        Отправить в поддержку
      </BusyButton>
      <Link href="/chats" className={secondary}>
        Назад
      </Link>
    </form>
  )
}
