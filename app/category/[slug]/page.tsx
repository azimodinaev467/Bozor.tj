import { productQuerySchema } from '@bozor/shared'
import { notFound } from 'next/navigation'
import { CatalogView } from '@/features/shop/catalog-view'
import { ShopFrame } from '@/features/shop/shop-frame'
import { getCategories, getProducts } from '@/lib/server/catalog'

interface Props {
  params: Promise<{ slug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function Page({ params, searchParams }: Props) {
  const { slug } = await params
  const category = (await getCategories()).find((c) => c.slug === slug)
  if (!category) notFound()
  const query = productQuerySchema.parse(await searchParams)
  return (
    <ShopFrame>
      <CatalogView
        title={category.name}
        path={`/category/${category.slug}`}
        query={query}
        list={await getProducts({ ...query, category: category.slug })}
      />
    </ShopFrame>
  )
}
