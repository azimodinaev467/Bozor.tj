'use client'

import { wrap } from '@/lib/styles'
import { ChatView } from '@/features/chat/chat-view'
import { useStore } from '@/features/demo/store'
import { SharedModals } from '@/features/demo/shared-modals'
import { ShopHeader } from '@/features/shop/shop-header'
import { BottomNav } from '@/features/shop/bottom-nav'
import { ShopModals } from '@/features/shop/shop-modals'
import { HomePage } from '@/features/shop/home-page'
import { CatalogPage } from '@/features/shop/catalog-page'
import { ProductPage } from '@/features/shop/product-page'
import { CartPage } from '@/features/shop/cart-page'
import { FavoritesPage } from '@/features/shop/favorites-page'
import { ProfilePage } from '@/features/shop/profile-page'

export function Shop() {
  const { page } = useStore()
  const pageTitle = 'text-3xl font-extrabold tracking-tight sm:text-4xl'
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <a href="#content" className="sr-only focus:not-sr-only">
        К содержанию
      </a>
      <ShopHeader />

      <main id="content" className={`${wrap} pt-5 pb-20 ${page === 'Главная' ? 'lg:pt-8' : 'sm:pt-8'} lg:pb-14`}>
        {page === 'Главная' && <HomePage />}
        {page === 'Каталог' && <CatalogPage />}
        {page === 'Избранное' && <FavoritesPage />}
        {page === 'Товар' && <ProductPage />}
        {page === 'Корзина' && <CartPage />}
        {page === 'Чаты' && (
          <>
            <h1 className={`${pageTitle} mb-5`}>Чаты</h1>
            {<ChatView asSeller={false} />}
          </>
        )}
        {page === 'Профиль' && <ProfilePage />}
      </main>

      <BottomNav />
      <footer className="hidden border-t border-line py-6 text-center text-sm text-muted lg:block">
        © Bozor.tj · Маркетплейс Таджикистана
      </footer>

      <ShopModals />
      <SharedModals />
    </div>
  )
}
