'use client'

import { primary, secondary, surface } from '@/lib/styles'
import { ProductGrid } from '@/features/catalog/product-grid'
import { ChatView } from '@/features/chat/chat-view'
import { OrderTable } from '@/features/orders/order-table'
import { useStore } from '@/features/demo/store'

export function ProfilePage() {
  const { navigate, products, favorites, orders, myOrders, setModal, name, setName, profileTab, setProfileTab } = useStore()
  const pageTitle = 'text-3xl font-extrabold tracking-tight sm:text-4xl'
  return (
    <>
      <h1 className={`${pageTitle} mb-5`}>Профиль</h1>
      <div className={`${surface} mb-5 flex flex-wrap items-center gap-3 p-4`}>
        <div className="mr-auto">
          <strong>{name || 'Гость'}</strong>
          <p className="text-sm text-muted">Демо-профиль · данные до перезагрузки</p>
        </div>
        {name ? (
          <button className={secondary} onClick={() => setName('')}>
            Выйти
          </button>
        ) : (
          <>
            <button className={primary} onClick={() => setModal('login')}>
              Войти
            </button>
            <button className={secondary} onClick={() => setModal('signup')}>
              Регистрация
            </button>
          </>
        )}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {['Заказы', 'Избранное', 'Чаты'].map((t) => (
          <button
            className={`min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold ${profileTab === t ? 'bg-brand text-white' : 'border border-line bg-surface hover:bg-soft'}`}
            aria-pressed={profileTab === t}
            key={t}
            onClick={() => setProfileTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      {profileTab === 'Заказы' ? (
        <OrderTable list={orders.filter((o) => myOrders.includes(o.id))} />
      ) : profileTab === 'Избранное' ? (
        <ProductGrid list={products.filter((p) => favorites.includes(p.id))} />
      ) : (
        <ChatView asSeller={false} />
      )}
      <p className="mt-6 text-sm text-muted">
        Продаёте на Bozor.tj?{' '}
        <a
          href="/seller"
          onClick={(e) => {
            e.preventDefault()
            navigate('/seller')
          }}
          className="font-semibold text-accent underline"
        >
          Кабинет продавца
        </a>
      </p>
    </>
  )
}
