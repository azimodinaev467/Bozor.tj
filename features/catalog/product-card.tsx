'use client'

import { productPath, type ProductCard as Card } from '@bozor/shared'
import Image from 'next/image'
import Link from 'next/link'
import { Icon } from '@/components/icon'
import { SOON, useBuyerAction } from '@/features/shop/notice'
import { discountOf, money } from '@/lib/format'
import { surface } from '@/lib/styles'

export function ProductCard({ p }: { p: Card }) {
  const act = useBuyerAction()
  const href = productPath(p.id, p.title)
  return (
    <article className={`${surface} min-w-0 overflow-hidden`}>
      <div className="relative aspect-[1.1] overflow-hidden bg-soft">
        <Link href={href} aria-label={`Открыть: ${p.title}`} className="block h-full w-full">
          {p.image && (
            <Image
              src={p.image}
              alt={p.title}
              fill
              sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
              className="object-cover motion-safe:transition-transform motion-safe:hover:scale-[1.03]"
            />
          )}
        </Link>
        {p.oldPrice !== null && (
          <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-brand px-3 py-1 text-sm font-bold text-white">
            −{discountOf(p.price, p.oldPrice)}%
          </span>
        )}
        <button
          onClick={() => act(SOON.favorite)}
          aria-label="Избранное"
          className="absolute top-2 right-2 grid size-11 cursor-pointer place-items-center rounded-full bg-surface/90 text-accent hover:bg-surface"
        >
          <Icon name="heart" size={20} />
        </button>
      </div>
      <div className="p-3 sm:p-4">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <strong className="text-lg font-extrabold text-price sm:text-xl">{money(p.price)}</strong>
          {p.oldPrice !== null && <del className="text-sm text-muted">{money(p.oldPrice)}</del>}
        </div>
        <Link href={href} className="mt-1 block min-h-11 text-sm font-semibold break-words hover:text-accent">
          {p.title}
        </Link>
        <div className="mt-1 flex items-center justify-between gap-1">
          <span className="min-w-0 truncate text-sm text-muted">{p.inStock ? p.shopName : 'Нет в наличии'}</span>
          <button
            onClick={() => act(SOON.cart)}
            disabled={!p.inStock}
            aria-label={`В корзину: ${p.title}`}
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-2xl bg-soft text-accent hover:bg-brand hover:text-white"
          >
            <Icon name="cart" size={20} />
          </button>
        </div>
      </div>
    </article>
  )
}
