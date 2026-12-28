import Link from 'next/link'
import { ProfileCard, RoleLinks, SellerPromo } from '@/features/auth/profile-card'
import { PushSettings } from '@/features/push/push-settings'
import { UnreadBadge } from '@/features/chat/badge'
import { secondary } from '@/lib/styles'

export function ProfilePage() {
  return (
    <>
      <h1 className="mb-5 text-3xl font-extrabold tracking-tight sm:text-4xl">Профиль</h1>
      <ProfileCard />
      <SellerPromo />
      <div className="mb-4 flex flex-wrap gap-2">
        {[
          ['/orders', 'Мои заказы'],
          ['/favorites', 'Избранное'],
          ['/chats', 'Чаты'],
          ['/chats/new', 'Поддержка'],
          ['/cart', 'Корзина'],
        ].map(([href = '', label]) => (
          <Link key={href} href={href} className={secondary}>
            {label}
            {href === '/chats' && <UnreadBadge side="mine" />}
          </Link>
        ))}
      </div>
      <PushSettings />
      <RoleLinks />
    </>
  )
}
