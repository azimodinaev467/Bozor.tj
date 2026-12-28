import type { SellerOrder } from '@bozor/shared'
import { money } from '@/lib/format'
import { DELIVERY } from './format'

export function OrderLines({ order }: { order: Pick<SellerOrder, 'items' | 'deliveryType' | 'deliveryPrice' | 'total'> }) {
  return (
    <div className="grid gap-1 text-sm">
      {order.items.map((item) => (
        <div key={item.productId} className="flex justify-between gap-3">
          <span className="min-w-0 break-words">
            {item.title} × {item.qty}
          </span>
          <span className="shrink-0">{money((Math.round(item.price * 100) * item.qty) / 100)}</span>
        </div>
      ))}
      <div className="flex justify-between gap-3 text-muted">
        <span>{DELIVERY[order.deliveryType]}</span>
        <span>{order.deliveryPrice ? money(order.deliveryPrice) : 'бесплатно'}</span>
      </div>
      <div className="flex justify-between gap-3 text-base font-extrabold">
        <span>Итого</span>
        <span>{money(order.total)}</span>
      </div>
    </div>
  )
}
