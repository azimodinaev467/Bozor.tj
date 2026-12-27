'use client'

import { Icon } from '@/components/icon'
import { money } from '@/lib/format'
import { primary, secondary, surface } from '@/lib/styles'
import { Photo } from '@/features/catalog/photo'
import { useStore } from '@/features/demo/store'

export function CartPage() {
  const { products, cart, setModal, count, total, delivery, cat, add, open } = useStore()
  const pageTitle = 'text-3xl font-extrabold tracking-tight sm:text-4xl'
  return (
    <>
      <h1 className={`${pageTitle} mb-5`}>Корзина</h1>
      {count ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <div className="space-y-3">
            {products
              .filter((p) => cart[p.id] > 0)
              .map((p) => (
                <article key={p.id} className={`${surface} flex flex-wrap items-center gap-3 p-3 sm:p-4`}>
                  <div className="size-16 overflow-hidden rounded-2xl">
                    <Photo p={p} />
                  </div>
                  <div className="min-w-36 flex-1">
                    <button onClick={() => open(p.id)} className="min-h-11 cursor-pointer text-left font-semibold">
                      {p.name}
                    </button>
                    <p className="font-bold text-price">{money(p.price)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button aria-label={`Уменьшить количество: ${p.name}`} className={`${secondary} px-3`} onClick={() => add(p.id, -1)}>
                      <Icon name="minus" size={17} />
                    </button>
                    <b>{cart[p.id]}</b>
                    <button aria-label={`Увеличить количество: ${p.name}`} className={`${secondary} px-3`} onClick={() => add(p.id)}>
                      <Icon name="plus" size={17} />
                    </button>
                  </div>
                </article>
              ))}
          </div>
          <div className={`${surface} h-fit p-5`}>
            <h2 className="text-lg font-bold">Итого</h2>
            <p className="mt-2 text-sm text-muted">Доставка: {delivery ? money(delivery) : 'бесплатно'}</p>
            <p className="my-3 text-2xl font-extrabold text-price">{money(total + delivery)}</p>
            <button className={`${primary} w-full`} onClick={() => setModal('checkout')}>
              Оформить заказ
            </button>
          </div>
        </div>
      ) : (
        <div className={`${surface} p-6`}>
          <p className="mb-4 text-muted">Корзина пока пуста.</p>
          <button className={primary} onClick={() => cat()}>
            Перейти в каталог
          </button>
        </div>
      )}
    </>
  )
}
