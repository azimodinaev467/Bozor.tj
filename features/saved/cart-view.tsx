'use client'

import { productPath, QTY_MAX } from '@bozor/shared'
import Image from 'next/image'
import Link from 'next/link'
import { Icon } from '@/components/icon'
import { Empty, LoadError } from '@/components/query-state'
import { ListSkeleton } from '@/components/skeleton'
import { money } from '@/lib/format'
import { primary, secondary, surface } from '@/lib/styles'
import { useCart, useCartChange } from './api'

const step = 'grid size-11 cursor-pointer place-items-center rounded-2xl bg-soft text-brand'

export function CartView() {
  const cart = useCart('always')
  const { mutate: change } = useCartChange()
  const items = cart.data
  if (!items) return cart.isError ? <LoadError error={cart.error} retry={() => cart.refetch()} /> : <ListSkeleton />
  if (!items.length)
    return (
      <div className="grid justify-items-start gap-3">
        <Empty>Корзина пуста.</Empty>
        <Link href="/catalog" className={primary}>
          Перейти в каталог
        </Link>
      </div>
    )
  const total = items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.qty, 0) / 100
  return (
    <div className="grid gap-3">
      {items.map((item) => (
        <article key={item.id} className={`${surface} flex gap-3 p-3 sm:p-4`}>
          <Link href={productPath(item.id, item.title)} className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-soft">
            {item.image && <Image src={item.image} alt={item.title} fill sizes="80px" className="object-cover" />}
          </Link>
          <div className="min-w-0 flex-1">
            <Link href={productPath(item.id, item.title)} className="block text-sm font-semibold break-words">
              {item.title}
            </Link>
            <p className="font-extrabold text-brand">{money(item.price)}</p>
            {item.stock !== null && item.qty > item.stock && <p className="text-sm text-danger">В наличии только {item.stock}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                aria-label="Меньше"
                className={step}
                disabled={item.qty <= 1}
                onClick={() => change({ product: item, to: item.qty - 1 })}
              >
                <Icon name="minus" size={18} />
              </button>
              <span className="min-w-6 text-center font-bold" aria-live="polite">
                {item.qty}
              </span>
              <button
                aria-label="Больше"
                className={step}
                disabled={item.qty >= (item.stock ?? QTY_MAX)}
                onClick={() => change({ product: item, to: item.qty + 1 })}
              >
                <Icon name="plus" size={18} />
              </button>
              <button className={`${secondary} ml-auto`} onClick={() => change({ product: item, to: 0 })}>
                Удалить
              </button>
            </div>
          </div>
        </article>
      ))}
      <div className={`${surface} p-5`}>
        <p className="text-xl font-extrabold">Итого: {money(total)}</p>
        <Link href="/checkout" className={`${primary} mt-3`}>
          Оформить заказ
        </Link>
      </div>
    </div>
  )
}
