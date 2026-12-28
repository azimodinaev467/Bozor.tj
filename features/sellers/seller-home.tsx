'use client'

import type { SellerShop } from '@bozor/shared'
import type { UseQueryResult } from '@tanstack/react-query'
import Link from 'next/link'
import { LoadError, Loading } from '@/components/query-state'
import { SellerChats } from '@/features/chat/seller-chats'
import { DeliverySettings } from '@/features/orders/delivery-settings'
import { Balance } from '@/features/orders/balance'
import { SellerOrders } from '@/features/orders/seller-orders'
import { SellerProducts } from '@/features/products/seller-products'
import { secondary, surface } from '@/lib/styles'
import { NoSubscription } from './no-subscription'
import { ShopDetails } from './shop-details'

// У каждого раздела свой адрес: «Назад» на телефоне и обновление страницы не выкидывают из него.
export const sellerPaths: Record<string, string> = {
  Обзор: '/seller',
  Товары: '/seller/products',
  Заказы: '/seller/orders',
  Чаты: '/seller/chats',
  Статистика: '/seller/stats',
  Подписка: '/seller/subscription',
}

// Разделы, которых ещё нет: в меню помечены «Скоро».
export const soonSections: Record<string, string> = {
  Статистика: 'Здесь будут продажи и выручка магазина.',
}

export function SellerHome({
  shop,
  section,
  open,
}: {
  shop: UseQueryResult<SellerShop>
  section: string
  open: (section: string) => void
}) {
  if (section in soonSections)
    return (
      <div className={`${surface} grid gap-1 p-5`}>
        <p className="text-lg font-bold">Скоро</p>
        <p className="text-sm text-muted">{soonSections[section]}</p>
      </div>
    )
  if (section === 'Заказы') return <SellerOrders />
  if (section === 'Чаты') return <SellerChats />
  if (shop.isPending) return <Loading />
  if (shop.isError) return <LoadError error={shop.error} retry={() => shop.refetch()} />
  const until = shop.data.subscriptionUntil
  const recheck = { run: () => void shop.refetch(), busy: shop.isFetching }
  if (section === 'Товары') return <SellerProducts subscribed={until !== null} recheck={recheck} />

  const subscription = until ? (
    <div className={`${surface} grid gap-2 p-5`}>
      <p className="font-bold">Подписка активна до {new Date(until).toLocaleDateString('ru-RU')}</p>
      <p className="text-sm text-muted">Ваши объявления видны покупателям.</p>
    </div>
  ) : (
    <NoSubscription recheck={recheck} />
  )

  if (section === 'Подписка')
    return (
      <div className="grid gap-4">
        {subscription}
        <p className={`${surface} p-5 text-sm text-muted`}>
          Оплата подписки на сайте — скоро. Пока её включает и продлевает администратор.
        </p>
      </div>
    )

  return (
    <div className="grid gap-4">
      {subscription}
      <Balance />
      <button type="button" className={`${secondary} justify-self-start`} onClick={() => open('Товары')}>
        Мои товары
      </button>
      <div className={`${surface} grid gap-4 p-5`}>
        <ShopDetails shop={shop.data} />
        <Link href={`/shop/${shop.data.slug}`} className="text-sm font-semibold text-brand underline">
          Страница магазина для покупателей
        </Link>
      </div>
      <DeliverySettings />
    </div>
  )
}
