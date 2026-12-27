import { productQuerySchema } from '@bozor/shared'
import { notFound } from 'next/navigation'
import { CatalogView } from '@/features/shop/catalog-view'
import { ShopFrame } from '@/features/shop/shop-frame'
import { getProducts, getShop } from '@/lib/server/catalog'
import { surface } from '@/lib/styles'

interface Props {
  params: Promise<{ slug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function Page({ params, searchParams }: Props) {
  const shop = await getShop((await params).slug)
  if (!shop) notFound()
  const query = productQuerySchema.parse(await searchParams)
  return (
    <ShopFrame>
      <div className={`${surface} mb-6 flex items-center gap-4 p-5`}>
        {shop.logoUrl && <img src={shop.logoUrl} alt="" className="size-16 shrink-0 rounded-2xl object-cover" />}
        <div className="min-w-0 text-sm break-words">
          <p className="text-muted">
            {shop.category} · {shop.city}, {shop.address}
          </p>
          <p className="mt-1">{shop.description}</p>
        </div>
      </div>
      <CatalogView title={shop.name} path={`/shop/${shop.slug}`} query={query} list={await getProducts({ ...query, shop: shop.slug })} />
    </ShopFrame>
  )
}
