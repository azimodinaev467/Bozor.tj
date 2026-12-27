import { DataList } from '@/components/data-list'
import { money } from '@/lib/format'
import { field } from '@/lib/styles'
import { ordersSeed } from '@/features/demo/seed'
import { useStore } from '@/features/demo/store'

export function OrderTable({ list, editable = false }: { list: typeof ordersSeed; editable?: boolean }) {
  const { setOrders } = useStore()
  return (
    <DataList
      headers={['Заказ', 'Товар', 'Покупатель', 'Дата', 'Сумма', 'Статус']}
      rows={list.map((o) => [
        `№ ${o.id}`,
        o.item,
        o.who,
        o.day,
        money(o.sum),
        editable ? (
          <select
            aria-label={`Статус заказа ${o.id}`}
            className={`${field} w-auto max-w-full`}
            value={o.status}
            onChange={(e) => setOrders((prev) => prev.map((r) => (r.id === o.id ? { ...r, status: e.target.value } : r)))}
          >
            {['Новый', 'В сборке', 'В пути', 'Доставлен', 'Отменён'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        ) : (
          <span className="font-semibold text-accent">{o.status}</span>
        ),
      ])}
    />
  )
}
