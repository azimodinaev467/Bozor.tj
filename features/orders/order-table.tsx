import { DataList } from '@/components/data-list'
import { money } from '@/lib/format'
import { ordersSeed } from '@/features/demo/seed'

export function OrderTable({ list }: { list: typeof ordersSeed }) {
  return (
    <DataList
      headers={['Заказ', 'Товар', 'Покупатель', 'Дата', 'Сумма', 'Статус']}
      rows={list.map((o) => [
        `№ ${o.id}`,
        o.item,
        o.who,
        o.day,
        money(o.sum),
        <span className="font-semibold text-accent">{o.status}</span>,
      ])}
    />
  )
}
