'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Icon } from '@/components/icon'
import { buyerNav, isCurrent } from './nav'

export function BottomNav() {
  const pathname = usePathname()
  return (
    <nav aria-label="Нижнее меню" className="fixed inset-x-0 bottom-0 z-10 grid h-16 grid-cols-5 border-t border-line bg-canvas lg:hidden">
      {buyerNav.map(([label, icon, href]) => {
        const active = isCurrent(pathname, href)
        return (
          <Link
            key={href}
            href={href}
            prefetch={false}
            aria-current={active ? 'page' : undefined}
            className={`flex h-16 flex-col items-center justify-center gap-1 text-xs ${active ? 'font-bold text-[#9E7B4F]' : 'text-muted'}`}
          >
            <Icon name={icon} size={22} />
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
