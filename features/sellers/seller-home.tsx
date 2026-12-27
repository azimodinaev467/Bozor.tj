'use client'

import type { Shop } from '@bozor/shared'
import type { UseQueryResult } from '@tanstack/react-query'
import { Empty, LoadError, Loading } from '@/components/query-state'
import { surface } from '@/lib/styles'
import { ShopDetails } from './shop-details'

export function SellerHome({ shop, section }: { shop: UseQueryResult<Shop>; section: string }) {
  if (section !== 'Обзор') return <Empty>Этот раздел появится на следующих этапах.</Empty>
  if (shop.isPending) return <Loading />
  if (shop.isError) return <LoadError error={shop.error} retry={() => shop.refetch()} />
  return (
    <div className="grid gap-4">
      <div className={`${surface} p-5`}>
        <ShopDetails shop={shop.data} />
      </div>
      <Empty>Добавление товаров откроется на следующих этапах. Нужна будет активная подписка.</Empty>
    </div>
  )
}
