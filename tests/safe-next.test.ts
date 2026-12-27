import { describe, expect, it } from 'vitest'
import { safeNext } from '@/lib/safe-next'

describe('safeNext', () => {
  it.each(['/', '/cart', '/favorites', '/?product=3', '/?view=catalog&category=%D0%95%D0%B4%D0%B0', '/profile/shop'])(
    'оставляет внутренний путь %s',
    (path) => expect(safeNext(path)).toBe(path),
  )

  it.each([
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '\\\\evil.example',
    '/..//evil.example',
    '/.//evil.example',
    '/a/../..//evil.example',
    '/%2e%2e//evil.example',
    '/\t/evil.example',
    'javascript:alert(1)',
    'evil.example',
    '',
    undefined,
    ['/cart'],
  ])('чужой адрес %j заменяет на главную', (value) => expect(safeNext(value)).toBe('/'))
})
