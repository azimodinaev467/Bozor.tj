import type { Metadata } from 'next'
import { QueryProvider } from '@/features/providers/query-provider'
import './globals.css'

export const metadata: Metadata = {
  title: 'Bozor.tj - Маркетплейс Таджикистана',
  description: 'Маркетплейс Таджикистана',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="ru">
      <body>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  )
}
