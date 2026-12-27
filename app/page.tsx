import { App } from '@/features/app'

type Params = Promise<Record<string, string | string[] | undefined>>

// Адрес «/?product=3» или «/?view=catalog» возвращает человека туда, где он был до входа.
export default async function Page({ searchParams }: { searchParams: Params }) {
  const params = await searchParams
  const one = (key: string) => (typeof params[key] === 'string' ? params[key] : undefined)
  const product = Number(one('product')) || undefined
  const catalog = one('view') === 'catalog'
  return (
    <App
      initialPage={product ? 'Товар' : catalog ? 'Каталог' : 'Главная'}
      initialProduct={product}
      initialCategory={catalog ? one('category') : undefined}
      initialSearch={catalog ? one('q') : undefined}
    />
  )
}
