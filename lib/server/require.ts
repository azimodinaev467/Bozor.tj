import { productIdFromSlug, productPath } from '@bozor/shared'
import { notFound, permanentRedirect } from 'next/navigation'
import { getCategories, getProduct, getShop } from './catalog'

// Вызывается из layout: он выше loading.tsx, поэтому 404 и 308 уходят настоящими кодами,
// а не «200 со скелетоном».

export async function requireProduct(slug: string) {
  const id = productIdFromSlug(slug)
  const product = id ? await getProduct(id) : null
  if (!product) notFound()
  const path = productPath(product.id, product.title)
  // Старый адрес или прежнее название — один раз и навсегда на новый.
  if (slug !== path.slice('/product/'.length)) permanentRedirect(path)
  return { product, path }
}

export async function requireCategory(slug: string) {
  return (await getCategories()).find((category) => category.slug === slug) ?? notFound()
}

export async function requireShop(slug: string) {
  return (await getShop(slug)) ?? notFound()
}
