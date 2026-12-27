import { productQuerySchema } from '@bozor/shared'
import { CategoryTiles } from '@/features/catalog/category-tiles'
import { CatalogView } from '@/features/shop/catalog-view'
import { ShopFrame } from '@/features/shop/shop-frame'
import { getCategories, getProducts } from '@/lib/server/catalog'

export const metadata = { title: 'Каталог — Bozor.tj' }

const titles = { hits: 'Хиты', new: 'Новинки', sale: 'Скидки' }

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = productQuerySchema.parse(await searchParams)
  const [categories, list] = await Promise.all([getCategories(), getProducts(query)])
  return (
    <ShopFrame>
      {!query.tab && (
        <div className="mb-6">
          <CategoryTiles categories={categories} />
        </div>
      )}
      <CatalogView title={query.tab ? titles[query.tab] : 'Все товары'} path="/catalog" query={query} list={list} />
    </ShopFrame>
  )
}
