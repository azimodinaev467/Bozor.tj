'use client'

import { Modal } from '@/components/modal'
import { money, date } from '@/lib/format'
import { primary, field } from '@/lib/styles'
import { categories } from '@/features/catalog/data'
import { useStore } from '@/features/demo/store'
import { useMe } from '@/features/auth/api'

export function ShopModals() {
  const {
    products,
    cart,
    setCart,
    orders,
    setOrders,
    setMyOrders,
    category,
    setCategory,
    price,
    setPrice,
    brand,
    setBrand,
    rating,
    setRating,
    modal,
    setModal,
    setNotice,
    setProfileTab,
    total,
    delivery,
    go,
    filtered,
  } = useStore()
  const name = useMe().data?.name
  return (
    <>
      {modal === 'filter' && (
        <Modal title="Фильтры каталога" close={() => setModal('')} sheet>
          <div className="grid gap-4">
            <label className="grid gap-1 text-sm font-semibold">
              Категория
              <select className={field} value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Все категории</option>
                {categories.map((c) => (
                  <option key={c[0]}>{c[0]}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Цена до, смн
              <input
                className={field}
                type="number"
                min="0"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="Без ограничения"
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Бренд
              <select className={field} value={brand} onChange={(e) => setBrand(e.target.value)}>
                <option value="">Все бренды</option>
                {[...new Set(products.map((p) => p.brand))].map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={rating} onChange={(e) => setRating(e.target.checked)} /> Рейтинг от 4,8
            </label>
            <button className={primary} onClick={() => setModal('')}>
              Показать товары ({filtered.length})
            </button>
          </div>
        </Modal>
      )}
      {modal === 'checkout' && (
        <Modal title="Оформление заказа" close={() => setModal('')}>
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              const base = Math.max(...orders.map((o) => o.id)) + 1
              const next = products
                .filter((p) => cart[p.id] > 0)
                .map((p, i) => ({
                  id: base + i,
                  who: String(f.get('name')).trim(),
                  item: cart[p.id] > 1 ? `${p.name} × ${cart[p.id]}` : p.name,
                  sum: p.price * cart[p.id],
                  day: date(),
                  status: 'Новый',
                  shop: p.shop,
                }))
              setOrders((prev) => [...prev, ...next])
              setMyOrders((prev) => [...prev, ...next.map((o) => o.id)])
              setCart({})
              setModal('')
              setProfileTab('Заказы')
              go('Профиль')
              setNotice('Демо-заказ оформлен')
            }}
          >
            <p className="text-sm text-muted">
              Демо-заказ, деньги не списываются · {delivery ? `доставка ${money(delivery)}` : 'доставка бесплатная'}. Реальная доставка не
              оформляется.
            </p>
            <label className="grid gap-1 text-sm font-semibold">
              Получатель
              <input name="name" className={field} defaultValue={name} required />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Телефон
              <input type="tel" className={field} placeholder="+992" required />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Адрес доставки
              <input className={field} required />
            </label>
            <button className={primary}>Подтвердить · {money(total + delivery)}</button>
          </form>
        </Modal>
      )}
    </>
  )
}
