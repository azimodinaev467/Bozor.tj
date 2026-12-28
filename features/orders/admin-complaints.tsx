'use client'

import type { Complaint } from '@bozor/shared'
import { BusyButton } from '@/components/busy'
import { Empty, LoadError, Loading } from '@/components/query-state'
import { BlockShop } from '@/features/sellers/block-shop'
import { money } from '@/lib/format'
import { secondary, surface } from '@/lib/styles'
import { useComplaints } from './api'
import { when } from './format'

// Жалобы «Я не получил». Пока жалоба открыта, выплата по заказу заморожена.
export function AdminComplaints() {
  const list = useComplaints()
  if (list.isPending) return <Loading />
  if (list.isError) return <LoadError error={list.error} retry={() => list.refetch()} />
  const items = list.data.pages.flatMap((page) => page.items)
  if (!items.length) return <Empty>Жалоб нет.</Empty>
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted">
        Покупатель пишет, что не получил заказ. Выплата по такому заказу заморожена. Решение по жалобе и возврат денег появятся на следующем
        этапе.
      </p>
      {items.map((item) => (
        <ComplaintCard key={item.id} item={item} />
      ))}
      {list.hasNextPage && (
        <BusyButton className={secondary} busy={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          Показать ещё
        </BusyButton>
      )}
    </div>
  )
}

function ComplaintCard({ item }: { item: Complaint }) {
  return (
    <article aria-label={`Жалоба по заказу №${item.orderId}`} className={`${surface} grid gap-3 p-4`}>
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-extrabold">
          Заказ №{item.orderId} · {money(item.total)}
        </h2>
        <span className="text-sm text-muted">{when(item.createdAt)}</span>
      </div>
      <div className="grid gap-1 text-sm break-words">
        <p>
          Покупатель: {item.buyerName}, <a href={`tel:+${item.buyerPhone}`}>+{item.buyerPhone}</a>
        </p>
        <p>
          Магазин: {item.shopName}, <a href={`tel:+${item.shopPhone}`}>+{item.shopPhone}</a>
        </p>
        <p className="font-bold text-danger">
          Жалоб на магазин: {item.shopComplaints}
          {item.shopBlocked && ' · магазин заблокирован'}
        </p>
        {item.delivered && (
          <p>
            {item.delivered.byAdmin ? 'Доставку без QR отметил' : 'QR отсканировал'}: {item.delivered.name}, +{item.delivered.phone},{' '}
            {when(item.delivered.at)}
          </p>
        )}
        {item.rejectedScans > 0 && <p>Отклонённых сканирований: {item.rejectedScans}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <BlockShop shopId={item.shopId} name={item.shopName} blocked={item.shopBlocked} />
      </div>
    </article>
  )
}
