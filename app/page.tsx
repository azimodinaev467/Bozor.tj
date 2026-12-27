import { productQuerySchema } from '@bozor/shared'
import { HomePage } from '@/features/shop/home-page'
import { ShopFrame } from '@/features/shop/shop-frame'
import { getCategories, getProducts } from '@/lib/server/catalog'

type Params = Promise<Record<string, string | string[] | undefined>>

export default async function Page({ searchParams }: { searchParams: Params }) {
  const tab = productQuerySchema.parse(await searchParams).tab ?? 'new'
  const [categories, products] = await Promise.all([getCategories(), getProducts({ tab })])
  return (
    <ShopFrame home>
      <HomePage categories={categories} products={products.items.slice(0, 8)} tab={tab} />
    </ShopFrame>
  )
}
