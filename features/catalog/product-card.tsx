'use client'

import { productPath, type ProductCard as Card } from '@bozor/shared'
import Image from 'next/image'
import { BusyButton } from '@/components/busy'
import { Icon } from '@/components/icon'
import { IntentLink } from '@/components/intent-link'
import { useCartChange, useFavoriteChange, useFavorites } from '@/features/saved/api'
import { useBuyerAction, useNotify } from '@/features/shop/notice'
import { discountOf, money } from '@/lib/format'
import { surface } from '@/lib/styles'

export function ProductCard({ p }: { p: Card }) {
  const act = useBuyerAction()
  const notify = useNotify()
  const toCart = useCartChange()
  const toFavorites = useFavoriteChange()
  const liked = useFavorites().data?.some((item) => item.id === p.id) ?? false
  const href = productPath(p.id, p.title)
  return (
    <article className={`${surface} min-w-0 overflow-hidden`}>
      <div className="relative aspect-[1.1] overflow-hidden bg-soft">
        <IntentLink href={href} aria-label={`Открыть: ${p.title}`} className="block h-full w-full">
          {p.image && (
            <Image
              src={p.image}
              alt={p.title}
              fill
              sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
              className="object-cover motion-safe:transition-transform motion-safe:hover:scale-[1.03]"
            />
          )}
        </IntentLink>
        {p.oldPrice !== null && (
          <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-brand px-3 py-1 text-sm font-bold text-white">
            −{discountOf(p.price, p.oldPrice)}%
          </span>
        )}
        <button
          onClick={() => act(() => toFavorites.mutate({ product: p, on: !liked }))}
          aria-label="Избранное"
          aria-pressed={liked}
          className="absolute top-2 right-2 grid size-11 cursor-pointer place-items-center rounded-full bg-surface/90 text-brand hover:bg-surface"
        >
          <Icon name="heart" size={20} fill={liked} />
        </button>
      </div>
      <div className="p-3 sm:p-4">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <strong className="text-lg font-extrabold text-brand sm:text-xl">{money(p.price)}</strong>
          {p.oldPrice !== null && <del className="text-sm text-muted">{money(p.oldPrice)}</del>}
        </div>
        <IntentLink href={href} className="mt-1 block min-h-11 text-sm font-semibold break-words hover:text-brand">
          {p.title}
        </IntentLink>
        <div className="mt-1 flex items-center justify-between gap-1">
          <span className="min-w-0 truncate text-sm text-muted">{p.inStock ? p.shopName : 'Нет в наличии'}</span>
          <BusyButton
            busy={toCart.isPending}
            onClick={() => act(() => toCart.mutate({ product: p, to: 'add' }, { onSuccess: () => notify('Добавлено в корзину') }))}
            disabled={!p.inStock}
            aria-label={`В корзину: ${p.title}`}
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-2xl bg-brand text-white hover:bg-brand-dark"
          >
            <Icon name="cart" size={20} />
          </BusyButton>
        </div>
      </div>
    </article>
  )
}
