'use client'

import type { SellerShop } from '@bozor/shared'
import type { UseQueryResult } from '@tanstack/react-query'
import Link from 'next/link'
import { Empty, LoadError, Loading } from '@/components/query-state'
import { SellerProducts } from '@/features/products/seller-products'
import { surface } from '@/lib/styles'
import { ShopDetails } from './shop-details'

export function SellerHome({ shop, section }: { shop: UseQueryResult<SellerShop>; section: string }) {
  if (shop.isPending) return <Loading />
  if (shop.isError) return <LoadError error={shop.error} retry={() => shop.refetch()} />
  const until = shop.data.subscriptionUntil
  if (section === 'Товары') return <SellerProducts subscribed={until !== null} />
  if (section === 'Обзор' || section === 'Подписка')
    return (
      <div className="grid gap-4">
        <p className={`${surface} p-5 ${until ? 'text-accent' : 'text-danger'}`}>
          {until
            ? `Подписка активна до ${new Date(until).toLocaleDateString('ru-RU')}`
            : 'Подписка не активна. Пока нет оплаты, её включает администратор.'}
        </p>
        {section === 'Обзор' && (
          <div className={`${surface} grid gap-4 p-5`}>
            <ShopDetails shop={shop.data} />
            <Link href={`/shop/${shop.data.slug}`} className="text-sm font-semibold text-accent underline">
              Страница магазина для покупателей
            </Link>
          </div>
        )}
      </div>
    )
  return <Empty>Этот раздел появится на следующих этапах.</Empty>
}
