import type { Shop } from '@bozor/shared'
import { money } from '@/lib/format'

export function ShopDetails({ shop }: { shop: Omit<Shop, 'name' | 'slug'> & { name: string } }) {
  const rows = [
    ['Категория', shop.category],
    ['Город и адрес', `${shop.city}, ${shop.address}`],
    ['Телефон', `+${shop.phone}`],
    ['Доставка', shop.delivery.self ? `${money(shop.delivery.self.price)}: ${shop.delivery.self.areas}` : 'нет'],
    ['Самовывоз', shop.delivery.pickup ? 'да' : 'нет'],
    ['Описание', shop.description],
  ]
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3">
        {shop.logoUrl && (
          <img src={shop.logoUrl} alt={`Логотип магазина «${shop.name}»`} className="size-16 rounded-2xl border border-line object-cover" />
        )}
        <strong className="min-w-0 text-lg break-words">{shop.name}</strong>
      </div>
      <dl className="grid gap-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-0.5 sm:grid-cols-[140px_1fr]">
            <dt className="text-muted">{label}</dt>
            <dd className="break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
