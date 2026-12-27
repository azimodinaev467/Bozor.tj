import type { ReactNode } from 'react'
import { wrap } from '@/lib/styles'
import { BottomNav } from './bottom-nav'
import { NoticeProvider } from './notice'
import { ShopHeader } from './shop-header'

export function ShopFrame({ children, query, home = false }: { children: ReactNode; query?: string; home?: boolean }) {
  return (
    <NoticeProvider>
      <div className="min-h-screen bg-canvas text-ink">
        <a href="#content" className="sr-only focus:not-sr-only">
          К содержанию
        </a>
        <ShopHeader query={query} />
        <main id="content" className={`${wrap} pt-5 pb-20 ${home ? 'lg:pt-8' : 'sm:pt-8'} lg:pb-14`}>
          {children}
        </main>
        <BottomNav />
        <footer className="hidden border-t border-line py-6 text-center text-sm text-muted lg:block">
          © Bozor.tj · Маркетплейс Таджикистана
        </footer>
      </div>
    </NoticeProvider>
  )
}
