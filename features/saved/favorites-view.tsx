'use client'

import Link from 'next/link'
import { Empty, LoadError } from '@/components/query-state'
import { GridSkeleton } from '@/components/skeleton'
import { ProductGrid } from '@/features/catalog/product-grid'
import { primary } from '@/lib/styles'
import { useFavorites } from './api'

export function FavoritesView() {
  const favorites = useFavorites('always')
  const items = favorites.data
  if (!items) return favorites.isError ? <LoadError error={favorites.error} retry={() => favorites.refetch()} /> : <GridSkeleton />
  if (!items.length)
    return (
      <div className="grid justify-items-start gap-3">
        <Empty>В избранном пока ничего нет.</Empty>
        <Link href="/catalog" className={primary}>
          Перейти в каталог
        </Link>
      </div>
    )
  return <ProductGrid list={items} />
}
