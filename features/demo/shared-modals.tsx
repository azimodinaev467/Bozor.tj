'use client'

import { Modal } from '@/components/modal'
import { money, date } from '@/lib/format'
import { primary, field } from '@/lib/styles'
import { categories } from '@/features/catalog/data'
import { SUB_PRICE } from '@/features/demo/seed'
import { useStore } from '@/features/demo/store'

export function SharedModals() {
  const { setProducts, setStores, modal, setModal, notice, setNotice, setPayments, seller } = useStore()
  return (
    <>
      {notice && (
        <div
          role="status"
          className="fixed right-4 bottom-24 z-20 max-w-[calc(100%-2rem)] rounded-2xl bg-brand-dark px-4 py-3 text-sm font-semibold text-white shadow-lg lg:bottom-5"
        >
          {notice}
        </div>
      )}
      {modal === 'product' && (
        <Modal title="Добавить товар" close={() => setModal('')}>
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              setProducts((prev) => [
                ...prev,
                {
                  id: Math.max(...prev.map((p) => p.id)) + 1,
                  name: String(f.get('name')),
                  brand: String(f.get('brand')),
                  price: Number(f.get('price')),
                  category: String(f.get('category')),
                  description: String(f.get('desc')),
                  rating: 0,
                  reviews: 0,
                  shop: 'Sound Lab',
                  status: 'На модерации',
                  badge: 'Новинка',
                },
              ])
              setModal('')
              setNotice('Товар отправлен на модерацию')
            }}
          >
            {[
              ['name', 'Название'],
              ['brand', 'Бренд'],
              ['price', 'Цена, смн'],
            ].map(([k, l]) => (
              <label key={k} className="grid gap-1 text-sm font-semibold">
                {l}
                <input name={k} className={field} type={k === 'price' ? 'number' : 'text'} min={k === 'price' ? 1 : undefined} required />
              </label>
            ))}
            <label className="grid gap-1 text-sm font-semibold">
              Категория
              <select className={field} name="category">
                {categories.map((c) => (
                  <option key={c[0]}>{c[0]}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Описание
              <textarea name="desc" className={`${field} py-2`} required />
            </label>
            <button className={primary}>На модерацию</button>
          </form>
        </Modal>
      )}
      {modal === 'renew' && (
        <Modal title="Продлить подписку" close={() => setModal('')}>
          <p className="mb-4 text-sm text-muted">Демонстрационный платёж на {money(SUB_PRICE)}. Деньги не списываются.</p>
          <button
            className={primary}
            onClick={() => {
              const [d, m, y] = seller.due.split('.').map(Number)
              const next = new Date(Math.max(new Date(y, m - 1, d).getTime(), Date.now()))
              next.setDate(next.getDate() + 30)
              setStores((prev) => prev.map((s, i) => (i === 0 ? { ...s, due: next.toLocaleDateString('ru-RU'), late: false } : s)))
              setPayments((prev) => [{ day: date(), sum: SUB_PRICE }, ...prev])
              setModal('')
              setNotice('Подписка продлена в демо')
            }}
          >
            Подтвердить продление
          </button>
        </Modal>
      )}
    </>
  )
}
