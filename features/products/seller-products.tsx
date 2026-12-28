'use client'

import type { SellerProduct } from '@bozor/shared'
import { useState } from 'react'
import { BusyButton } from '@/components/busy'
import { Icon } from '@/components/icon'
import { Empty, LoadError, Loading } from '@/components/query-state'
import { FormError } from '@/features/auth/auth-card'
import { NoSubscription, type Recheck } from '@/features/sellers/no-subscription'
import { money } from '@/lib/format'
import { primary, secondary, surface } from '@/lib/styles'
import { useDeleteProduct, useMyProducts } from './api'
import { ProductForm } from './product-form'

export function SellerProducts({ subscribed, recheck }: { subscribed: boolean; recheck: Recheck }) {
  const list = useMyProducts()
  const remove = useDeleteProduct()
  // undefined — форма закрыта, null — новое объявление.
  const [editing, setEditing] = useState<SellerProduct | null>()
  if (editing !== undefined) return <ProductForm key={editing?.id ?? 'new'} product={editing} close={() => setEditing(undefined)} />
  if (list.isPending) return <Loading />
  if (list.isError) return <LoadError error={list.error} retry={() => list.refetch()} />
  const products = list.data.pages.flatMap((page) => page.items)
  return (
    <div className="grid gap-3">
      {subscribed ? (
        <button className={primary} onClick={() => setEditing(null)}>
          <Icon name="plus" size={18} />
          Добавить товар
        </button>
      ) : (
        <NoSubscription hidden={products.length > 0} recheck={recheck} />
      )}
      <FormError error={remove.error} retry={() => remove.variables && remove.mutate(remove.variables)} />
      {!products.length && <Empty>Пока нет товаров</Empty>}
      {products.map((p) => (
        <article key={p.id} className={`${surface} flex flex-wrap items-center gap-3 p-4`}>
          {p.photos[0] && <img src={p.photos[0]} alt={p.title} loading="lazy" className="size-16 rounded-2xl object-cover" />}
          <div className="mr-auto min-w-40 flex-1 text-sm break-words">
            <strong>{p.title}</strong>
            <p className="text-muted">
              {p.categoryName} · {money(p.finalPrice)}
              {p.discount > 0 && ` (−${p.discount}%)`} · {p.stock === null ? 'без остатка' : `остаток: ${p.stock}`}
            </p>
          </div>
          <button className={secondary} onClick={() => setEditing(p)}>
            Изменить
          </button>
          <BusyButton
            className={secondary}
            busy={remove.isPending && remove.variables === p.id}
            disabled={remove.isPending}
            onClick={() => window.confirm(`Удалить «${p.title}»?`) && remove.mutate(p.id)}
          >
            Удалить
          </BusyButton>
        </article>
      ))}
      {list.hasNextPage && (
        <BusyButton className={secondary} busy={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          Показать ещё
        </BusyButton>
      )}
    </div>
  )
}
