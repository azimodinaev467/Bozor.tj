import type { Metadata } from 'next'
import { NetworkStatus } from '@/components/network-status'
import { Inter } from 'next/font/google'
import { QueryProvider } from '@/features/providers/query-provider'
import { SITE_URL } from '@/lib/seo'
import { NoticeProvider } from '@/features/shop/notice'
import './globals.css'

// Шрифт лежит на нашем сервере и не задерживает показ страницы.
const inter = Inter({ subsets: ['latin', 'cyrillic', 'cyrillic-ext'], variable: '--font-inter' })

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Bozor.tj — маркетплейс Таджикистана', template: '%s — Bozor.tj' },
  description: 'Товары от магазинов Таджикистана: продукты, одежда, техника, еда, спорт и товары для дома.',
  icons: { icon: '/favicon.png', apple: '/icon-192.png' },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={inter.variable}>
      <body>
        <QueryProvider>
          <NoticeProvider>{children}</NoticeProvider>
          <NetworkStatus />
        </QueryProvider>
      </body>
    </html>
  )
}
