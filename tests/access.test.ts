/// <reference types="vite/client" />
import type { Role, User } from '@bozor/shared'
import { NextRequest } from 'next/server'
import type { ReactElement, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Forbidden } from '@/components/forbidden'
import { SecondFactorNeeded } from '@/features/auth/second-factor-needed'
import { Guard } from '@/lib/server/guard'
import { getSession } from '@/lib/server/session'
import { config, middleware } from '@/middleware'

vi.mock('@/lib/server/session', () => ({ getSession: vi.fn() }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-pathname': '/closed' }) }))

type GuardElement = ReactElement<{ role?: Role; children: ReactNode }>

const pages = import.meta.glob<{ default: () => GuardElement }>('../app/**/page.tsx')
const CLOSED: Record<string, Role | undefined> = {
  admin: 'admin',
  seller: 'seller',
  profile: undefined,
  cart: undefined,
  favorites: undefined,
  chats: undefined,
  checkout: undefined,
  pay: undefined,
  orders: undefined,
}

// «../app/(protected)/admin/[[...section]]/page.tsx» → «admin»
const section = (file: string) => file.split('/').find((part, i) => i > 1 && !part.startsWith('(')) ?? ''
const closed = Object.keys(pages).filter((file) => section(file) in CLOSED)

const user = (...roles: Role[]): User => ({ id: '1', name: 'Тест', phone: '992900000001', avatar: null, roles })
const session = (value: User | null) => vi.mocked(getSession).mockResolvedValue(value)

beforeEach(() => vi.mocked(getSession).mockReset())

describe('закрытые страницы', () => {
  it('найдены все разделы', () => {
    expect([...new Set(closed.map(section))].sort()).toEqual(Object.keys(CLOSED).sort())
  })

  describe.each(closed)('%s', (file) => {
    const role = CLOSED[section(file)]
    const guard = async () => {
      const element = ((await pages[file]?.()) as { default: () => GuardElement }).default()
      expect(element.type, 'страница должна сама проверять доступ через Guard').toBe(Guard)
      expect(element.props.role).toBe(role)
      return element.props
    }

    it('гостя отправляет на вход', async () => {
      session(null)
      await expect(Guard(await guard())).rejects.toMatchObject({ digest: expect.stringContaining('/login?next=%2Fclosed') })
    })

    it('пускает только нужную роль', async () => {
      const props = await guard()
      session(user('buyer'))
      const forBuyer = (await Guard(props)) as ReactElement
      if (role) expect(forBuyer.type).toBe(Forbidden)
      else expect(forBuyer).toBe(props.children)
      session(user('buyer', role ?? 'buyer'))
      expect(await Guard(props)).toBe(props.children)
    })
  })
})

describe('администратор без второго кода', () => {
  const props = async (file: string) => ((await pages[file]?.()) as { default: () => GuardElement }).default().props

  it.each(['setup', 'login'] as const)('вместо «нет доступа» видит, что сделать (%s)', async (secondFactor) => {
    session({ ...user('buyer'), secondFactor })
    const shown = (await Guard(await props('../app/(protected)/admin/[[...section]]/page.tsx'))) as ReactElement<{ kind: string }>
    expect(shown.type).toBe(SecondFactorNeeded)
    expect(shown.props.kind).toBe(secondFactor)
  })

  it('чужой раздел закрыт как обычно', async () => {
    session({ ...user('buyer'), secondFactor: 'setup' })
    const shown = (await Guard(await props('../app/(protected)/seller/[[...section]]/page.tsx'))) as ReactElement
    expect(shown.type).toBe(Forbidden)
  })
})

describe('открытие магазина', () => {
  const props = async () =>
    ((await pages['../app/(protected)/profile/shop/page.tsx']?.()) as { default: () => GuardElement }).default().props

  it('админу закрыто, покупателю открыто', async () => {
    const guard = await props()
    session(user('buyer', 'admin'))
    expect(((await Guard(guard)) as ReactElement).type).toBe(Forbidden)
    session(user('buyer'))
    expect(await Guard(guard)).toBe(guard.children)
  })
})

describe('middleware', () => {
  it.each([
    '/admin',
    '/admin/payments',
    '/seller',
    '/seller/orders',
    '/profile',
    '/cart',
    '/favorites',
    '/chats',
    '/checkout',
    '/pay/1',
    '/orders/1',
  ])('гость на %s уходит на вход', (path) => {
    const response = middleware(new NextRequest(`http://localhost:3000${path}`))
    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe(`http://localhost:3000/login?next=${encodeURIComponent(path)}`)
  })

  it('стоит на всех закрытых разделах', () => {
    expect(config.matcher).toEqual(expect.arrayContaining(Object.keys(CLOSED).map((name) => `/${name}/:path*`)))
  })
})
