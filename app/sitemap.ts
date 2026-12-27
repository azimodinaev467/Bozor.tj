import { productPath } from '@bozor/shared'
import type { MetadataRoute } from 'next'
import { getCategories, getSitemap } from '@/lib/server/catalog'
import { absolute } from '@/lib/seo'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, { products, shops }] = await Promise.all([getCategories(), getSitemap()])
  return [
    ...['/', '/catalog', '/rules'].map((path) => ({ url: absolute(path) })),
    ...categories.map((category) => ({ url: absolute(`/category/${category.slug}`) })),
    ...shops.map((shop) => ({ url: absolute(`/shop/${shop.slug}`) })),
    ...products.map((product) => ({ url: absolute(productPath(product.id, product.title)), lastModified: product.updatedAt })),
  ]
}
