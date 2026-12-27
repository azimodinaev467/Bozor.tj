import type { Metadata } from 'next'

export const SITE_URL = (process.env.SITE_URL || 'http://localhost:3000').replace(/\/$/, '')
export const SITE_NAME = 'Bozor.tj'
export const absolute = (path: string) => `${SITE_URL}${path}`

// Описание для поиска: одна строка, не длиннее 160 знаков.
export const excerpt = (text: string) => {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length <= 160 ? line : `${line.slice(0, 157).trimEnd()}…`
}

// Telegram и соцсети надёжнее показывают JPEG, поэтому фото для ссылок отдаётся отдельно.
export const shareImage = (url: string | null) =>
  url ? url.replace(/^\/api\/v1\/uploads\/([0-9a-f-]{36})\.webp$/, '/api/v1/uploads/og/$1.jpg') : '/og.jpg'

interface PageMeta {
  title: string
  description: string
  path: string
  image?: string | null
  index?: boolean
}

export function pageMeta({ title, description, path, image = null, index = true }: PageMeta): Metadata {
  const picture = absolute(shareImage(image))
  return {
    title,
    description,
    alternates: { canonical: absolute(path) },
    robots: index ? undefined : { index: false, follow: true },
    openGraph: { title, description, url: absolute(path), siteName: SITE_NAME, locale: 'ru_RU', type: 'website', images: [picture] },
    twitter: { card: 'summary_large_image', title, description, images: [picture] },
  }
}

// Закрытые и служебные страницы: в поиск не попадают.
export const privateMeta = (title: string, description: string): Metadata => ({
  title,
  description,
  robots: { index: false, follow: false },
})

// Страницы списков: у фильтров и сортировки общий canonical, у номера страницы свой.
export function listPath(path: string, query: { tab?: string; page: number }) {
  const params = new URLSearchParams()
  if (query.tab) params.set('tab', query.tab)
  if (query.page > 1) params.set('page', String(query.page))
  return params.size ? `${path}?${params}` : path
}
