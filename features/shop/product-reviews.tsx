'use client'

import { pageSchema, reviewSchema, type Product } from '@bozor/shared'
import { useInfiniteQuery } from '@tanstack/react-query'
import { BusyButton } from '@/components/busy'
import { LoadError } from '@/components/query-state'
import { Stars } from '@/components/stars'
import { api } from '@/features/auth/api'
import { MediaList } from '@/features/orders/media'
import { secondary } from '@/lib/styles'

export function ProductReviews({ productId, rating }: { productId: string; rating: Product['rating'] }) {
  const list = useInfiniteQuery({
    queryKey: ['reviews', productId],
    enabled: rating.count > 0,
    queryFn: async ({ pageParam }) =>
      pageSchema(reviewSchema).parse(await api(`/products/${productId}/reviews${pageParam ? `?cursor=${pageParam}` : ''}`)),
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
  })
  const items = list.data?.pages.flatMap((page) => page.items) ?? []
  return (
    <>
      <h2 className="mt-6 text-lg font-bold">Отзывы</h2>
      {rating.average === null ? (
        <p className="mt-2 text-muted">Отзывов пока нет.</p>
      ) : (
        <p className="mt-2 flex flex-wrap items-center gap-2">
          <Stars rating={rating.average} />
          <span className="font-bold">{rating.average.toFixed(1).replace('.', ',')}</span>
          <span className="text-muted">отзывов: {rating.count}</span>
        </p>
      )}
      {list.isError && !list.data && <LoadError error={list.error} retry={() => list.refetch()} />}
      <ul className="mt-3 grid gap-4">
        {items.map((review) => (
          <li key={review.id} className="grid gap-1 border-t border-line pt-3 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-bold break-words">{review.author}</span>
              <Stars rating={review.rating} />
              <span className="text-muted">{new Date(review.createdAt).toLocaleDateString('ru-RU')}</span>
            </p>
            {review.body && <p className="break-words whitespace-pre-line">{review.body}</p>}
            <MediaList files={review.files} />
          </li>
        ))}
      </ul>
      {list.hasNextPage && (
        <BusyButton className={`${secondary} mt-3`} busy={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          Показать ещё отзывы
        </BusyButton>
      )}
    </>
  )
}
