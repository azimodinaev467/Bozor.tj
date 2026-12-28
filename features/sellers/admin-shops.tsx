'use client'

import { BusyButton } from '@/components/busy'
import { Empty, LoadError, Loading } from '@/components/query-state'
import { FormError } from '@/features/auth/auth-card'
import { primary, secondary, surface } from '@/lib/styles'
import { useAdminShops, useSubscription } from './api'
import { BlockShop } from './block-shop'

export function AdminShops() {
  const list = useAdminShops()
  const subscription = useSubscription()
  if (list.isPending) return <Loading />
  if (list.isError) return <LoadError error={list.error} retry={() => list.refetch()} />
  const shops = list.data.pages.flatMap((page) => page.items)
  if (!shops.length) return <Empty>Одобренных магазинов пока нет</Empty>
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted">Пока нет оплаты, подписка включается вручную для проверки. Без неё товары скрыты.</p>
      <FormError error={subscription.error} retry={() => subscription.variables && subscription.mutate(subscription.variables)} />
      {shops.map((shop) => (
        <article key={shop.id} className={`${surface} flex flex-wrap items-center gap-3 p-5`}>
          <div className="mr-auto min-w-48 flex-1 text-sm break-words">
            <strong className="text-base">{shop.name}</strong>
            <p className="text-muted">
              {shop.ownerName}, +{shop.ownerPhone} · товаров: {shop.products}
            </p>
            <p className={shop.complaints ? 'font-bold text-danger' : 'text-muted'}>
              Жалоб: {shop.complaints}
              {shop.blocked && ' · магазин заблокирован'}
            </p>
            <p className={shop.subscriptionUntil ? 'text-brand' : 'text-danger'}>
              {shop.subscriptionUntil
                ? `Подписка до ${new Date(shop.subscriptionUntil).toLocaleDateString('ru-RU')}`
                : 'Подписка не активна'}
            </p>
          </div>
          <BusyButton
            className={primary}
            busy={subscription.isPending && subscription.variables.shopId === shop.id && subscription.variables.on}
            disabled={subscription.isPending}
            onClick={() => subscription.mutate({ shopId: shop.id, on: true })}
          >
            {shop.subscriptionUntil ? 'Продлить на 30 дней' : 'Включить на 30 дней'}
          </BusyButton>
          {shop.subscriptionUntil && (
            <BusyButton
              className={secondary}
              busy={subscription.isPending && subscription.variables.shopId === shop.id && !subscription.variables.on}
              disabled={subscription.isPending}
              onClick={() => subscription.mutate({ shopId: shop.id, on: false })}
            >
              Отключить
            </BusyButton>
          )}
          <BlockShop shopId={shop.id} name={shop.name} blocked={shop.blocked} />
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
