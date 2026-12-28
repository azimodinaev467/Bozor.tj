import type { Metadata } from 'next'
import { breadcrumbs, JsonLd } from '@/components/json-ld'
import { ProductView } from '@/features/shop/product-view'
import { ShopFrame } from '@/features/shop/shop-frame'
import { money } from '@/lib/format'
import { absolute, excerpt, pageMeta } from '@/lib/seo'
import { requireProduct } from '@/lib/server/require'

type Props = { params: Promise<{ slug: string }> }

const load = async ({ params }: Props) => requireProduct((await params).slug)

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
  const { product, path } = await load(props)
  return (
    <ShopFrame>
      <JsonLd
        data={{
          '@type': 'Product',
          name: product.title,
          description: product.description,
          image: product.photos.map(absolute),
          category: product.categoryName,
          // Только настоящие оценки; без отзывов поля нет.
          ...(product.rating.count
            ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: product.rating.average, reviewCount: product.rating.count } }
            : {}),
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
