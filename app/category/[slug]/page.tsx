import type { Metadata } from 'next'
import { breadcrumbs, JsonLd } from '@/components/json-ld'
import { listPath, pageMeta } from '@/lib/seo'
import { productQuerySchema } from '@bozor/shared'
import { CatalogView } from '@/features/shop/catalog-view'
import { ShopFrame } from '@/features/shop/shop-frame'
import { getProducts } from '@/lib/server/catalog'
import { requireCategory } from '@/lib/server/require'

interface Props {
  params: Promise<{ slug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const category = await requireCategory((await params).slug)
  const query = productQuerySchema.parse(await searchParams)
  return pageMeta({
    title: query.page > 1 ? `${category.name}, страница ${query.page}` : `${category.name}: купить в Таджикистане`,
    description: `Категория «${category.name}» на Bozor.tj: предложения магазинов Таджикистана, цены в сомони.`,
    path: listPath(`/category/${category.slug}`, { page: query.page }),
  })
}

export default async function Page({ params, searchParams }: Props) {
  const { slug } = await params
  const query = productQuerySchema.parse(await searchParams)
  const [category, list] = await Promise.all([requireCategory(slug), getProducts({ ...query, category: slug })])
  return (
    <ShopFrame>
      <JsonLd
        data={breadcrumbs([
          ['Главная', '/'],
          ['Каталог', '/catalog'],
          [category.name, `/category/${category.slug}`],
        ])}
      />
      <CatalogView title={category.name} path={`/category/${category.slug}`} query={query} list={list} />
    </ShopFrame>
  )
}
