'use client'

import Link from 'next/link'
import { BusyButton } from '@/components/busy'
import { Icon } from '@/components/icon'
import { primary, secondary, surface } from '@/lib/styles'
import { useLogout, useMe } from './api'
import { AvatarField } from './avatar-field'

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
        <BusyButton className={secondary} busy={logout.isPending || logout.isSuccess} onClick={() => logout.mutate()}>
          {logout.isError ? 'Не вышло, повторить' : 'Выйти'}
        </BusyButton>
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
      {user && <AvatarField user={user} />}
    </div>
  )
}

export function SellerPromo() {
  const me = useMe()
  const roles = me.data?.roles
  if (me.isPending) return null
  if (roles?.includes('seller'))
    return (
      <Link href="/seller" className={`${primary} mb-5 w-full sm:w-auto`}>
        <Icon name="box" size={20} />
        Мой магазин
      </Link>
    )
  // Администратор не открывает магазин.
  if (roles?.includes('admin')) return null
  return (
    <div className={`${surface} mb-5 flex flex-wrap items-center gap-3 p-4`}>
      <p className="mr-auto min-w-48 flex-1 text-sm font-semibold">
        У вас есть магазин? Продавайте товары и получайте деньги прямо с сайта
      </p>
      <Link href="/profile/shop" className={primary}>
        Открыть магазин
      </Link>
    </div>
  )
}

export function RoleLinks() {
  const logout = useLogout(true)
  const roles = useMe().data?.roles ?? []
  const links = [
    roles.length > 0 && { href: '/profile/notifications', label: 'Уведомления' },
    roles.includes('admin') && { href: '/admin', label: 'Админ-панель' },
  ].filter((link) => link !== false)
  return (
    <p className="mt-6 flex flex-wrap gap-4 text-sm">
      {links.map((link) => (
        <Link key={link.href} href={link.href} className="font-semibold text-brand underline">
          {link.label}
        </Link>
      ))}
      {roles.length > 0 && (
        <button
          className="font-semibold text-brand underline"
          disabled={logout.isPending || logout.isSuccess}
          onClick={() => logout.mutate()}
        >
          {logout.isError ? 'Не вышло, повторить' : 'Выйти на всех устройствах'}
        </button>
      )}
    </p>
  )
}
