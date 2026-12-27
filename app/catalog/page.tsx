import { listPath, pageMeta } from '@/lib/seo'
import { productQuerySchema } from '@bozor/shared'
import { CategoryTiles } from '@/features/catalog/category-tiles'
import { CatalogView } from '@/features/shop/catalog-view'
import { ShopFrame } from '@/features/shop/shop-frame'
import { getCategories, getProducts } from '@/lib/server/catalog'

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

const titles = { hits: 'Хиты', new: 'Новинки', sale: 'Скидки' }

export async function generateMetadata({ searchParams }: Props) {
  const query = productQuerySchema.parse(await searchParams)
  const name = query.tab ? titles[query.tab] : 'Каталог'
  return pageMeta({
    title: query.page > 1 ? `${name}, страница ${query.page}` : name,
    description: query.tab
      ? `${name} на Bozor.tj: товары магазинов Таджикистана с ценами в сомони.`
      : 'Все товары и услуги магазинов Таджикистана по категориям, с ценами в сомони.',
    path: listPath('/catalog', query),
  })
}

export default async function Page({ searchParams }: Props) {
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
