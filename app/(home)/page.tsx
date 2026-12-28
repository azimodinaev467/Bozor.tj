import { JsonLd } from '@/components/json-ld'
import { absolute, pageMeta, SITE_NAME } from '@/lib/seo'
import { productQuerySchema } from '@bozor/shared'
import { HomePage } from '@/features/shop/home-page'
import { ShopFrame } from '@/features/shop/shop-frame'
import { getCategories, getProducts } from '@/lib/server/catalog'
import { getSession } from '@/lib/server/session'

type Params = Promise<Record<string, string | string[] | undefined>>

export const metadata = {
  ...pageMeta({
    title: 'Bozor.tj — маркетплейс Таджикистана',
    description: 'Покупайте у магазинов Таджикистана: продукты, одежда, техника, еда, спорт и товары для дома.',
    path: '/',
  }),
  title: { absolute: 'Bozor.tj — маркетплейс Таджикистана' },
}

export default async function Page({ searchParams }: { searchParams: Params }) {
  const tab = productQuerySchema.parse(await searchParams).tab ?? 'new'
  const [categories, products, user] = await Promise.all([
    getCategories(),
    getProducts({ tab }),
    // Главная должна открываться и когда вход не проверяется.
    getSession().catch(() => null),
  ])
  return (
    <ShopFrame home>
      <JsonLd data={{ '@type': 'Organization', name: SITE_NAME, url: absolute('/'), logo: absolute('/favicon.png') }} />
      <HomePage categories={categories} products={products.items.slice(0, 8)} tab={tab} seller={user?.roles.includes('seller') ?? false} />
    </ShopFrame>
  )
}
