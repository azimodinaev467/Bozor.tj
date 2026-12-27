'use client'

import Link from 'next/link'
import { primary, secondary, surface } from '@/lib/styles'
import { useLogout, useMe } from './api'

export function ProfileCard() {
  const me = useMe()
  const logout = useLogout()
  const user = me.data
  return (
    <div className={`${surface} mb-5 flex flex-wrap items-center gap-3 p-4`}>
      <div className="mr-auto">
        <strong>{user?.name ?? (me.isPending ? 'Загрузка…' : 'Гость')}</strong>
        <p className="text-sm text-muted">{me.isError ? 'Нет связи с сервером' : user ? `+${user.phone}` : 'Вы не вошли'}</p>
      </div>
      {me.isError ? (
        <button className={secondary} onClick={() => me.refetch()}>
          Повторить
        </button>
      ) : user ? (
        <button className={secondary} disabled={logout.isPending} onClick={() => logout.mutate()}>
          {logout.isError ? 'Не вышло, повторить' : 'Выйти'}
        </button>
      ) : (
        !me.isPending && (
          <>
            <Link href="/login?next=/profile" className={primary}>
              Войти
            </Link>
            <Link href="/register?next=/profile" className={secondary}>
              Регистрация
            </Link>
          </>
        )
      )}
    </div>
  )
}

export function RoleLinks() {
  const roles = useMe().data?.roles ?? []
  const links = [
    roles.includes('seller') && { href: '/seller', label: 'Кабинет продавца' },
    roles.includes('admin') && { href: '/admin', label: 'Админ-панель' },
  ].filter((link) => link !== false)
  return (
    <p className="mt-6 flex flex-wrap gap-4 text-sm">
      {links.map((link) => (
        <Link key={link.href} href={link.href} className="font-semibold text-accent underline">
          {link.label}
        </Link>
      ))}
    </p>
  )
}
