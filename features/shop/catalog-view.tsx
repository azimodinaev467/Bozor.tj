import type { ProductList, ProductQuery } from '@bozor/shared'
import Form from 'next/form'
import Link from 'next/link'
import { ProductGrid } from '@/features/catalog/product-grid'
import { field, secondary } from '@/lib/styles'

interface Props {
  title: string
  path: string
  query: ProductQuery
  list: ProductList
}

// Фильтры лежат в адресе: страницу можно переслать и обновить.
export function CatalogView({ title, path, query, list }: Props) {
  const pageLink = (page: number) => {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries({ q: query.q, tab: query.tab, sort: query.sort, max: query.max, page }))
      if (value !== undefined && value !== '') params.set(key, String(value))
    return `${path}?${params}`
  }
  return (
    <>
      <h1 className="text-3xl font-extrabold tracking-tight break-words sm:text-4xl">{title}</h1>
      {query.q && <p className="mt-2 break-words text-muted">Поиск: «{query.q}»</p>}
      <Form action={path} className="my-5 flex flex-wrap items-center gap-3" key={`${query.sort}-${query.max}`}>
        {query.q && <input type="hidden" name="q" value={query.q} />}
        {query.tab && <input type="hidden" name="tab" value={query.tab} />}
        <select name="sort" aria-label="Сортировка" defaultValue={query.sort ?? 'new'} className={`${field} w-auto max-w-full`}>
          <option value="new">Сначала новые</option>
          <option value="cheap">Сначала дешевле</option>
          <option value="expensive">Сначала дороже</option>
        </select>
        <input
          name="max"
          type="number"
          min="0"
          aria-label="Цена до, смн"
          placeholder="Цена до, смн"
          defaultValue={query.max}
          className={`${field} w-36`}
        />
        <button className={secondary}>Показать</button>
        <span className="text-sm text-muted">Найдено: {list.total}</span>
      </Form>
      <ProductGrid list={list.items} />
      {list.pages > 1 && (
        <nav aria-label="Страницы" className="mt-6 flex items-center justify-center gap-3">
          {list.page > 1 && (
            <Link href={pageLink(list.page - 1)} className={secondary}>
              Назад
            </Link>
          )}
          <span className="text-sm text-muted">
            {list.page} из {list.pages}
          </span>
          {list.page < list.pages && (
            <Link href={pageLink(list.page + 1)} className={secondary}>
              Дальше
            </Link>
          )}
        </nav>
      )}
    </>
  )
}
