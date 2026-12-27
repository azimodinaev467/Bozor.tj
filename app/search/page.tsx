import { pageMeta } from '@/lib/seo'
import { productQuerySchema } from '@bozor/shared'
import { CatalogView } from '@/features/shop/catalog-view'
import { ShopFrame } from '@/features/shop/shop-frame'
import { getProducts } from '@/lib/server/catalog'

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export async function generateMetadata({ searchParams }: Props) {
  const { q } = productQuerySchema.parse(await searchParams)
  return pageMeta({
    title: q ? `Поиск: ${q}` : 'Поиск',
    description: q ? `Результаты поиска «${q}» на Bozor.tj.` : 'Поиск товаров и услуг на Bozor.tj.',
    path: '/search',
    index: false,
  })
}

export default async function Page({ searchParams }: Props) {
  const query = productQuerySchema.parse(await searchParams)
  return (
    <ShopFrame query={query.q}>
      <CatalogView title="Поиск" path="/search" query={query} list={await getProducts(query)} />
    </ShopFrame>
  )
}
