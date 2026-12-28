import type { MetadataRoute } from 'next'
import { absolute } from '@/lib/seo'

export const dynamic = 'force-dynamic'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      // Фото товаров лежат под /api, их индексировать можно.
      allow: ['/', '/api/v1/uploads/'],
      disallow: [
        '/admin',
        '/seller',
        '/profile',
        '/cart',
        '/favorites',
        '/checkout',
        '/pay',
        '/orders',
        '/chats',
        '/login',
        '/register',
        '/reset-password',
        '/api/',
      ],
    },
    sitemap: absolute('/sitemap.xml'),
  }
}
