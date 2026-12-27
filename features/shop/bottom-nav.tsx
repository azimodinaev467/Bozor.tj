'use client'

import { Icon } from '@/components/icon'
import { buyerNav } from '@/features/demo/seed'
import { useStore } from '@/features/demo/store'

export function BottomNav() {
  const { page, count, go, cat } = useStore()
  return (
    <nav
      aria-label="Нижнее меню"
      className="fixed inset-x-0 bottom-0 z-10 grid h-16 grid-cols-5 border-t border-[#EADBC9] bg-white lg:hidden"
    >
      {buyerNav.map(([label, icon]) => (
        <button
          key={label}
          aria-current={page === label ? 'page' : undefined}
          onClick={() => (label === 'Каталог' ? cat() : go(label))}
          className={`relative flex h-16 cursor-pointer flex-col items-center justify-center gap-1 text-xs ${page === label ? 'font-bold text-[#9E7B4F]' : 'text-muted'}`}
        >
          <Icon name={icon} size={22} />
          {label}
          {label === 'Корзина' && count > 0 && (
            <span className="absolute top-1.5 left-[55%] rounded-full bg-brand px-1.5 text-xs text-white">{count}</span>
          )}
        </button>
      ))}
    </nav>
  )
}
