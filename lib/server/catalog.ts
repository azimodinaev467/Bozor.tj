import {
  productListSchema,
  productSchema,
  publicCategorySchema,
  publicShopSchema,
  HOLD_DAYS,
  settingsSchema,
  sitemapSchema,
  type ProductQuery,
  type PublicCategory,
} from '@bozor/shared'
import { headers as requestHeaders } from 'next/headers'
import { cache } from 'react'
import { z } from 'zod'

const API_URL = process.env.API_URL || 'http://127.0.0.1:4000'

// Товары без кэша: новое объявление видно сразу. null — не найдено.
async function load<T extends z.ZodType>(
  path: string,
  schema: T,
  revalidate?: number,
  headers?: Record<string, string>,
): Promise<z.output<T> | null> {
  const response = await fetch(`${API_URL}/api/v1${path}`, revalidate ? { next: { revalidate } } : { cache: 'no-store', headers })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`API ответил ${response.status}`)
  return schema.parse((await response.json()).data)
}

export const getCategories = cache(
  async (): Promise<PublicCategory[]> => (await load('/categories', z.array(publicCategorySchema), 60)) ?? [],
)

export async function getProducts(query: Partial<ProductQuery>) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== '') params.set(key, String(value))
  // API считает поиски по адресу посетителя, а не по адресу самого сайта.
  const visitor = (await requestHeaders()).get('x-forwarded-for')
  const list = await load(`/products?${params}`, productListSchema, undefined, visitor ? { 'x-forwarded-for': visitor } : {})
  return list ?? { items: [], total: 0, page: 1, pages: 0 }
}

// Срок из настроек админки. Без API (например, во время сборки) показывается обычный.
export async function getHoldDays(): Promise<number> {
  try {
    return (await load('/rules', settingsSchema, 60))?.holdDays ?? HOLD_DAYS
  } catch {
    return HOLD_DAYS
  }
}

export const getSitemap = async () => (await load('/sitemap', sitemapSchema)) ?? { products: [], shops: [] }

export const getProduct = cache((id: string) => load(`/products/${encodeURIComponent(id)}`, productSchema))
export const getShop = cache((slug: string) => load(`/shops/${encodeURIComponent(slug)}`, publicShopSchema))
