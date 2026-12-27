import { productQuerySchema } from '@bozor/shared'
import { CatalogView } from '@/features/shop/catalog-view'
import { ShopFrame } from '@/features/shop/shop-frame'
import { getProducts } from '@/lib/server/catalog'

export const metadata = { title: 'Поиск — Bozor.tj' }

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = productQuerySchema.parse(await searchParams)
  return (
    <ShopFrame query={query.q}>
      <CatalogView title="Поиск" path="/search" query={query} list={await getProducts(query)} />
    </ShopFrame>
  )
}
