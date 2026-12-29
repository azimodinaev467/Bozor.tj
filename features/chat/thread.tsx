'use client'

import { MESSAGE_MAX, ticketStatusNames, type Conversation } from '@bozor/shared'
import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BusyButton, UploadProgress } from '@/components/busy'
import { LoadError } from '@/components/query-state'
import { ListSkeleton } from '@/components/skeleton'
import { FormError } from '@/features/auth/auth-card'
import { filesProblem, hasFiles, MediaList, MediaPicker, noFiles } from '@/features/orders/media'
import { when } from '@/features/orders/format'
import { field, primary, secondary, surface } from '@/lib/styles'
import { useConversation, useMarkRead, useMessages, useSend } from './api'
import { subtitle } from './chat-list'

export function Thread({ id }: { id: string }) {
  const found = useConversation(id)
  const list = useMessages(id)
  const { mutate: markRead } = useMarkRead(id)
  const chat = found.data
  // Страницы идут от новых к старым, на экране старые сверху.
  const messages = list.data?.pages.flatMap((page) => page.items).reverse() ?? []
  const newest = messages.at(-1)?.id
  const observer = chat?.role === 'observer'
  const loaded = chat !== undefined
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (newest) end.current?.scrollIntoView({ block: 'nearest' })
  }, [newest])

  // Прочитанным считается то, что человек действительно видит: не в свёрнутой вкладке.
  useEffect(() => {
    if (!newest || observer || !loaded) return
    const seen = () => {
      if (document.visibilityState === 'visible') markRead()
    }
    seen()
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [newest, observer, loaded, markRead])

  if (!chat || !list.data) {
    const error = found.error ?? list.error
    return error ? <LoadError error={error} retry={() => void Promise.all([found.refetch(), list.refetch()])} /> : <ListSkeleton />
  }

  return (
    <div className="grid gap-3">
      <ThreadTitle chat={chat} />
      {list.hasNextPage && (
        <BusyButton className={`${secondary} justify-self-center`} busy={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          Показать раньше
        </BusyButton>
      )}
      <ul aria-label="Сообщения" className="grid gap-2">
        {messages.map((message) => (
          <li key={message.id} className={`grid min-w-0 gap-1 ${message.mine ? 'justify-items-end' : 'justify-items-start'}`}>
            <div
              className={`grid max-w-[85%] min-w-0 gap-2 rounded-3xl px-4 py-2 ${message.mine ? 'bg-brand text-white' : surface} ${message.files.some((file) => file.kind === 'video') ? 'w-full sm:max-w-sm' : ''}`}
            >
              {message.body && <p className="break-words whitespace-pre-line">{message.body}</p>}
              <MediaList files={message.files} />
            </div>
            <span className="px-2 text-xs text-muted">
              {message.author} · {when(message.createdAt)}
            </span>
          </li>
        ))}
      </ul>
      {!messages.length && <p className="text-center text-sm text-muted">Напишите первое сообщение.</p>}
      {observer ? (
        <p className="text-sm text-muted">Только чтение: в переписку покупателя и магазина писать нельзя.</p>
      ) : (
        <Composer id={id} />
      )}
      <div ref={end} className="scroll-mb-20" />
    </div>
  )
}

function ThreadTitle({ chat }: { chat: Conversation }) {
  if (chat.role === 'observer') return null
  const order = chat.role === 'seller' ? '/seller/orders' : chat.orderId && chat.role !== 'staff' ? `/orders/${chat.orderId}` : null
  return (
    <div className={`${surface} grid gap-1 p-4`}>
      <h2 className="text-lg font-extrabold break-words">{chat.title}</h2>
      {chat.person && (
        <a href={`tel:+${chat.person.phone}`} className="text-sm">
          +{chat.person.phone}
        </a>
      )}
      {chat.type === 'support' && chat.role === 'author' && chat.status === 'closed' && (
        <p className="text-sm text-muted">{ticketStatusNames.closed}. Напишите, если вопрос остался.</p>
      )}
      {order ? (
        <Link href={order} className="justify-self-start text-sm font-semibold text-brand underline">
          {subtitle(chat) || 'Заказы'}
        </Link>
      ) : (
        subtitle(chat) && <p className="text-sm font-semibold text-brand">{subtitle(chat)}</p>
      )}
    </div>
  )
}

function Composer({ id }: { id: string }) {
  const send = useSend(id)
  const [body, setBody] = useState('')
  const [files, setFiles] = useState(noFiles)
  const [attach, setAttach] = useState(false)
  // Один ключ на черновик: «Повторить» после обрыва не отправит сообщение дважды.
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [problem, setProblem] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const wrong = !body.trim() && !hasFiles(files) ? 'Напишите сообщение или приложите файл' : filesProblem(files)
    setProblem(wrong)
    if (wrong || send.isPending) return
    send.mutate(
      { data: { key, body }, files },
      {
        onSuccess: () => {
          setBody('')
          setFiles(noFiles)
          setAttach(false)
          setKey(crypto.randomUUID())
        },
      },
    )
  }

  return (
    <form onSubmit={submit} className={`${surface} grid gap-3 p-3`} aria-label="Новое сообщение">
      <textarea
        aria-label="Сообщение"
        placeholder="Сообщение…"
        className={`${field} py-2`}
        rows={2}
        maxLength={MESSAGE_MAX}
        value={body}
        onChange={(event) => setBody(event.target.value)}
      />
      {attach && <MediaPicker files={files} onChange={setFiles} locked={send.isPending} />}
      <UploadProgress percent={send.percent} what="файлов" />
      {problem && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {problem}
        </p>
      )}
      <FormError error={send.error} retry={() => send.variables && send.mutate(send.variables)} />
      <div className="flex flex-wrap justify-between gap-2">
        <button
          type="button"
          className={secondary}
          aria-expanded={attach}
          onClick={() => {
            if (attach) setFiles(noFiles)
            setAttach(!attach)
          }}
        >
          {attach ? 'Убрать файлы' : 'Фото или видео'}
        </button>
        <BusyButton type="submit" className={primary} busy={send.isPending}>
          Отправить
        </BusyButton>
      </div>
    </form>
  )
}
