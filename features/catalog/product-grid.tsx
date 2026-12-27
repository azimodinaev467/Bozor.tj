import type { ProductCard as Card } from '@bozor/shared'
import { surface } from '@/lib/styles'
import { ProductCard } from './product-card'

export function ProductGrid({ list }: { list: Card[] }) {
  return list.length ? (
    <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
      {list.map((p) => (
        <ProductCard key={p.id} p={p} />
      ))}
    </div>
  ) : (
    <div className={`${surface} p-6 text-muted`}>Пока нет товаров</div>
  )
}
