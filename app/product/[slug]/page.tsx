import { productIdFromSlug, productPath } from '@bozor/shared'
import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { breadcrumbs, JsonLd } from '@/components/json-ld'
import { ProductView } from '@/features/shop/product-view'
import { ShopFrame } from '@/features/shop/shop-frame'
import { money } from '@/lib/format'
import { absolute, excerpt, pageMeta } from '@/lib/seo'
import { getProduct } from '@/lib/server/catalog'

type Props = { params: Promise<{ slug: string }> }

// Скрытый, удалённый или несуществующий товар — настоящий 404.
async function load({ params }: Props) {
  const { slug } = await params
  const id = productIdFromSlug(slug)
  const product = id ? await getProduct(id) : null
  if (!product) notFound()
  return { slug, product, path: productPath(product.id, product.title) }
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { product, path } = await load(props)
  return pageMeta({
    title: `${product.title} — ${money(product.price)}`,
    description: excerpt(`${product.description} Магазин «${product.shopName}» на Bozor.tj.`),
    path,
    image: product.image,
  })
}

export default async function Page(props: Props) {
  const { slug, product, path } = await load(props)
  // Старый адрес или прежнее название — один раз и навсегда на новый.
  if (slug !== path.slice('/product/'.length)) permanentRedirect(path)
  return (
    <ShopFrame>
      <JsonLd
        data={{
          '@type': 'Product',
          name: product.title,
          description: product.description,
          image: product.photos.map(absolute),
          category: product.categoryName,
          offers: {
            '@type': 'Offer',
            url: absolute(path),
            price: product.price.toFixed(2),
            priceCurrency: 'TJS',
            availability: `https://schema.org/${product.inStock ? 'InStock' : 'OutOfStock'}`,
            seller: { '@type': 'Organization', name: product.shopName },
          },
        }}
      />
      <JsonLd
        data={breadcrumbs([
          ['Главная', '/'],
          [product.categoryName, `/category/${product.categorySlug}`],
          [product.title, path],
        ])}
      />
      <ProductView product={product} />
    </ShopFrame>
  )
}
