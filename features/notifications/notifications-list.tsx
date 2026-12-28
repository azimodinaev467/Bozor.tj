'use client'

import { notificationSchema, pageSchema, type Notification } from '@bozor/shared'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { BusyButton } from '@/components/busy'
import { Empty, LoadError, Loading } from '@/components/query-state'
import { api } from '@/features/auth/api'
import { FormError } from '@/features/auth/auth-card'
import { secondary, surface } from '@/lib/styles'

const key = ['notifications'] as const

const text = ({ type, payload }: Notification) =>
  type === 'application.approved'
    ? `Магазин «${payload.shopName}» одобрен. Теперь у вас есть кабинет продавца.`
    : `Заявка на магазин «${payload.shopName}» отклонена. Причина: ${payload.reason}`

export function NotificationsList() {
  const client = useQueryClient()
  const list = useInfiniteQuery({
    queryKey: key,
    queryFn: async ({ pageParam }) =>
      pageSchema(notificationSchema).parse(await api(`/me/notifications${pageParam ? `?cursor=${pageParam}` : ''}`)),
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
  })
  const read = useMutation({
    mutationFn: () => api('/me/notifications/read', {}),
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  })
  const items = list.data?.pages.flatMap((page) => page.items) ?? []
  return (
    <main className="mx-auto grid min-h-screen w-full max-w-xl content-start gap-3 bg-canvas p-4 text-ink sm:py-8">
      <Link href="/profile" className="text-sm font-semibold text-brand underline">
        ← Профиль
      </Link>
      <h1 className="text-3xl font-extrabold tracking-tight">Уведомления</h1>
      {items.some((item) => !item.read) && (
        <BusyButton className={secondary} busy={read.isPending} onClick={() => read.mutate()}>
          Отметить прочитанными
        </BusyButton>
      )}
      <FormError error={read.error} retry={() => read.mutate()} />
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <LoadError error={list.error} retry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <Empty>Уведомлений нет</Empty>
      ) : (
        items.map((item) => (
          <Link key={item.id} href="/profile/shop" className={`${surface} block p-4 ${item.read ? '' : 'border-brand'}`}>
            <p className={`text-sm break-words ${item.read ? '' : 'font-bold'}`}>{text(item)}</p>
            <p className="mt-1 text-xs text-muted">{new Date(item.createdAt).toLocaleString('ru-RU')}</p>
          </Link>
        ))
      )}
      {list.hasNextPage && (
        <BusyButton className={secondary} busy={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          Показать ещё
        </BusyButton>
      )}
    </main>
  )
}
