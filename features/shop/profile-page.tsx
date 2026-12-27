'use client'

import { ProductGrid } from '@/features/catalog/product-grid'
import { ChatView } from '@/features/chat/chat-view'
import { OrderTable } from '@/features/orders/order-table'
import { useStore } from '@/features/demo/store'
import { ProfileCard, RoleLinks, SellerPromo } from '@/features/auth/profile-card'

export function ProfilePage() {
  const { products, favorites, orders, myOrders, profileTab, setProfileTab } = useStore()
  const pageTitle = 'text-3xl font-extrabold tracking-tight sm:text-4xl'
  return (
    <>
      <h1 className={`${pageTitle} mb-5`}>Профиль</h1>
      <ProfileCard />
      <SellerPromo />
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
      <RoleLinks />
    </>
  )
}
