'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Icon } from '@/components/icon'
import { useCart, useFavorites } from '@/features/saved/api'
import { useMe } from '@/features/auth/api'
import { UnreadBadge } from '@/features/chat/badge'
import { buyerNav, isCurrent, isPublic } from './nav'

export function BottomNav() {
  const pathname = usePathname()
  const signedIn = !!useMe().data
  // Корзина и избранное берутся заранее, чтобы открываться без ожидания.
  useCart()
  useFavorites()
  return (
    <nav aria-label="Нижнее меню" className="fixed inset-x-0 bottom-0 z-10 grid h-16 grid-cols-5 border-t border-line bg-canvas lg:hidden">
      {buyerNav.map(([label, icon, href]) => {
        const active = isCurrent(pathname, href)
        return (
          <Link
            key={href}
            href={href}
            prefetch={signedIn || isPublic(href)}
            aria-current={active ? 'page' : undefined}
            className={`relative flex h-16 flex-col items-center justify-center gap-1 text-xs ${active ? 'font-bold text-brand' : 'text-muted'}`}
          >
            <Icon name={icon} size={22} />
            {label}
            {href === '/profile' && <UnreadBadge side="mine" className="absolute top-1 left-1/2 ml-1" />}
          </Link>
        )
      })}
    </nav>
  )
}
