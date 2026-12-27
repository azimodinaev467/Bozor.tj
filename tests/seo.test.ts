import { productIdFromSlug, productPath } from '@bozor/shared'
import { describe, expect, it } from 'vitest'
import robots from '@/app/robots'
import { breadcrumbs, JsonLd } from '@/components/json-ld'
import { excerpt, listPath, pageMeta, shareImage } from '@/lib/seo'

describe('адреса товаров', () => {
  it('латиницей из названия, номер в конце', () => {
    expect(productPath('12', 'Плов праздничный, 400 г')).toBe('/product/plov-prazdnichnyy-400-g-12')
    expect(productPath('7', '🎁')).toBe('/product/7')
    expect(productIdFromSlug('plov-400-g-12')).toBe('12')
    expect(productIdFromSlug('12')).toBe('12')
    for (const slug of ['plov', 'plov-', 'a12', '']) expect(productIdFromSlug(slug), slug).toBeUndefined()
  })
})

describe('метаданные', () => {
  it('canonical, Open Graph и запрет индексации', () => {
    const meta = pageMeta({ title: 'Т', description: 'О', path: '/search', index: false })
    expect(meta.alternates?.canonical).toBe('http://localhost:3000/search')
    expect(meta.robots).toEqual({ index: false, follow: true })
    expect(meta.openGraph?.images).toEqual(['http://localhost:3000/og.jpg'])
    expect(listPath('/catalog', { page: 1 })).toBe('/catalog')
    expect(listPath('/catalog', { tab: 'sale', page: 2 })).toBe('/catalog?tab=sale&page=2')
    expect(shareImage('/api/v1/uploads/0f8fad5b-d9cb-469f-a165-70867728950e.webp')).toBe(
      '/api/v1/uploads/og/0f8fad5b-d9cb-469f-a165-70867728950e.jpg',
    )
    expect(excerpt('а\n'.repeat(200)).length).toBeLessThanOrEqual(160)
  })

  it('название товара не может закрыть тег script в разметке', () => {
    const html = JsonLd({ data: { name: '</script><script>alert(1)</script>' } }).props.dangerouslySetInnerHTML.__html as string
    expect(html).not.toContain('<')
    expect(JSON.parse(html).name).toBe('</script><script>alert(1)</script>')
    expect(breadcrumbs([['Главная', '/']]).itemListElement[0]).toMatchObject({ position: 1, item: 'http://localhost:3000/' })
  })

  it('robots закрывает кабинеты, корзину и вход', () => {
    const { rules } = robots()
    const disallow = Array.isArray(rules) ? [] : [rules.disallow].flat()
    for (const path of ['/admin', '/seller', '/profile', '/cart', '/login']) expect(disallow).toContain(path)
  })
})
