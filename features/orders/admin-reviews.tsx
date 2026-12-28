'use client'

import type { AdminReview } from '@bozor/shared'
import { BusyButton } from '@/components/busy'
import { Empty, LoadError, Loading } from '@/components/query-state'
import { Stars } from '@/components/stars'
import { FormError } from '@/features/auth/auth-card'
import { secondary, surface } from '@/lib/styles'
import { useAdminReviews, useHideReview } from './api'
import { when } from './format'
import { MediaList } from './media'

export function AdminReviews() {
  const list = useAdminReviews()
  if (list.isPending) return <Loading />
  if (list.isError) return <LoadError error={list.error} retry={() => list.refetch()} />
  const items = list.data.pages.flatMap((page) => page.items)
  if (!items.length) return <Empty>Отзывов пока нет.</Empty>
  return (
    <div className="grid gap-3">
      {items.map((item) => (
        <ReviewCard key={item.id} item={item} />
      ))}
      {list.hasNextPage && (
        <BusyButton className={secondary} busy={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          Показать ещё
        </BusyButton>
      )}
    </div>
  )
}

function ReviewCard({ item }: { item: AdminReview }) {
  const hide = useHideReview(item.id)
  return (
    <article aria-label={`Отзыв на «${item.productTitle}»`} className={`${surface} grid gap-2 p-4 text-sm`}>
      <h2 className="text-base font-extrabold break-words">{item.productTitle}</h2>
      <p className="break-words">
        {item.shopName} · {item.author}, <a href={`tel:+${item.phone}`}>+{item.phone}</a> · {when(item.createdAt)}
      </p>
      <Stars rating={item.rating} />
      {item.body && <p className="break-words whitespace-pre-line">{item.body}</p>}
      <MediaList files={item.files} />
      {item.hidden && <p className="font-bold text-danger">Скрыт: покупатели его не видят.</p>}
      <FormError error={hide.error} />
      <BusyButton className={`${secondary} justify-self-start`} busy={hide.isPending} onClick={() => hide.mutate(!item.hidden)}>
        {item.hidden ? 'Показать' : 'Скрыть'}
      </BusyButton>
    </article>
  )
}
