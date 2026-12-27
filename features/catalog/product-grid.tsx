import { surface } from '@/lib/styles'
import type { Product } from '@/features/catalog/data'
import { ProductCard } from '@/features/catalog/product-card'

export function ProductGrid({ list }: { list: Product[] }) {
  return list.length ? (
    <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
      {list.map((p) => (
        <ProductCard key={p.id} p={p} />
      ))}
    </div>
  ) : (
    <div className={`${surface} p-6 text-muted`}>Товаров пока нет.</div>
  )
}
