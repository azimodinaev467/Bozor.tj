'use client'

import { Icon } from '@/components/icon'
import { secondary, field } from '@/lib/styles'
import { ProductGrid } from '@/features/catalog/product-grid'
import { CategoryTiles } from '@/features/catalog/category-tiles'
import { useStore } from '@/features/demo/store'

export function CatalogPage() {
  const { tab, search, category, price, setPrice, brand, setBrand, rating, setRating, sort, setSort, setModal, cat, filtered } = useStore()
  const pageTitle = 'text-3xl font-extrabold tracking-tight sm:text-4xl'
  return (
    <>
      <h1 className={pageTitle}>{category || tab || 'Каталог'}</h1>
      {search && <p className="mt-2 text-muted">Поиск: «{search}»</p>}
      {!category && !search && !tab && (
        <div className="mt-5">
          <CategoryTiles />
        </div>
      )}
      <div className="my-5 flex flex-wrap items-center gap-3">
        <button className={secondary} onClick={() => setModal('filter')}>
          <Icon name="filter" size={19} />
          Фильтры
        </button>
        <select className={`${field} w-auto max-w-full`} aria-label="Сортировка" value={sort} onChange={(e) => setSort(e.target.value)}>
          {['Популярные', 'Сначала дешевле', 'Сначала дороже', 'По рейтингу'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <span className="text-sm text-muted">Найдено: {filtered.length}</span>
        {(category || tab || price || brand || rating || search) && (
          <button
            className={secondary}
            onClick={() => {
              cat()
              setPrice('')
              setBrand('')
              setRating(false)
            }}
          >
            Сбросить
          </button>
        )}
      </div>
      {<ProductGrid list={filtered} />}
    </>
  )
}
