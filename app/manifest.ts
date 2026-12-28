import type { MetadataRoute } from 'next'

// Нужен, чтобы сайт можно было добавить на экран «Домой» (на iPhone без этого нет уведомлений).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Bozor.tj — маркетплейс Таджикистана',
    short_name: 'Bozor.tj',
    start_url: '/',
    display: 'standalone',
    background_color: '#fefcfa',
    theme_color: '#ffd49d',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
