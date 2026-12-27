'use client'

import { primary, surface } from '@/lib/styles'
import { ProductGrid } from '@/features/catalog/product-grid'
import { useStore } from '@/features/demo/store'

export function FavoritesPage() {
  const { products, favorites, cat } = useStore()
  const pageTitle = 'text-3xl font-extrabold tracking-tight sm:text-4xl'
  return (
    <>
      <h1 className={`${pageTitle} mb-5`}>Избранное</h1>
      {favorites.length ? (
        <ProductGrid list={products.filter((p) => favorites.includes(p.id))} />
      ) : (
        <div className={`${surface} p-6`}>
          <p className="mb-4 text-muted">Нажмите на сердечко у товара, чтобы сохранить его здесь.</p>
          <button className={primary} onClick={() => cat()}>
            Перейти в каталог
          </button>
        </div>
      )}
    </>
  )
}
