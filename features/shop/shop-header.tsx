'use client'

import Link from 'next/link'
import { Icon } from '@/components/icon'
import { Logo } from '@/components/logo'
import Form from 'next/form'
import { usePathname } from 'next/navigation'
import { wrap } from '@/lib/styles'
import { deskNav, isCurrent } from './nav'

const round = 'grid size-11 cursor-pointer place-items-center rounded-full hover:bg-white/20'

export function ShopHeader({ query = '' }: { query?: string }) {
  const pathname = usePathname()
  const home = pathname === '/'
  return (
    <>
      <header className={`relative isolate overflow-hidden rounded-b-[28px] bg-[#c48b58] text-white lg:hidden ${home ? 'h-[300px]' : ''}`}>
        <img src="/bazar/banner1-waves.webp" alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
        <div className={`grid gap-3 px-4 pt-4 ${home ? '' : 'pb-5'}`}>
          <div className="flex items-center justify-between">
            <Link
              href="/"
              aria-label="Bozor.tj — главная"
              className="flex min-h-11 items-center text-[22px] leading-none font-extrabold tracking-[-0.04em]"
            >
              Bozor<span className="text-[#f6e0c0]">.tj</span>
            </Link>
            <Link
              href="/profile/notifications"
              aria-label="Уведомления"
              className="grid size-11 cursor-pointer place-items-center rounded-full hover:bg-white/20"
            >
              <Icon name="bell" size={24} />
            </Link>
          </div>
          <Form action="/search" role="search" className="flex h-11 items-center gap-2 rounded-full bg-[#fbeedc] pr-4 pl-1 text-ink">
            <button aria-label="Найти" className="grid size-11 shrink-0 cursor-pointer place-items-center text-accent">
              <Icon name="search" size={20} />
            </button>
            <input
              aria-label="Поиск товаров"
              className="h-full min-w-0 flex-1 bg-transparent text-sm placeholder:text-muted"
              placeholder="Найти товар..."
              name="q"
              key={query}
              defaultValue={query}
            />
          </Form>
          {home && (
            <>
              <div className="mt-3 justify-self-start drop-shadow-[0_2px_6px_rgba(59,36,21,.45)]">
                <h1 className="text-[26px] leading-[1.15] font-bold">
                  Больше
                  <br />
                  возможностей
                </h1>
                <p className="mt-2 text-[13px] font-medium">Покупай с комфортом</p>
                <Link
                  href="/catalog"
                  aria-label="Перейти в каталог"
                  className="mt-3 grid size-9 place-items-center rounded-full bg-[#fbeedc] text-accent"
                >
                  <Icon name="arrow" size={18} />
                </Link>
              </div>
              <img
                src="/bazar/bag-banner.webp"
                alt=""
                className="pointer-events-none absolute right-4 bottom-4 h-[140px] w-auto drop-shadow-[0_10px_10px_rgba(59,36,21,.35)]"
              />
            </>
          )}
        </div>
      </header>
      <header className="hidden bg-[linear-gradient(135deg,#c48b58_0%,#b08057_55%,#9e7b4f_100%)] text-white lg:block">
        <div className={`${wrap} flex flex-wrap items-center gap-x-4 gap-y-2 pt-4 pb-5 lg:flex-nowrap lg:gap-x-8 lg:py-4`}>
          <Link href="/" aria-label="Bozor.tj — главная">
            <Logo />
          </Link>
          <nav aria-label="Основное меню" className="hidden items-center gap-1 lg:flex">
            {deskNav.map(([label, href]) => (
              <Link
                key={href}
                href={href}
                prefetch={false}
                aria-current={isCurrent(pathname, href) ? 'page' : undefined}
                className={`flex min-h-11 items-center rounded-2xl px-3 text-sm font-semibold hover:bg-white/20 ${isCurrent(pathname, href) ? 'bg-white/25' : ''}`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <Form
            action="/search"
            role="search"
            className="order-3 flex h-12 w-full min-w-0 items-center gap-2 rounded-full bg-[#fbeedc] px-4 text-ink lg:order-none lg:max-w-xl lg:flex-1"
          >
            <button aria-label="Найти" className="grid size-11 shrink-0 cursor-pointer place-items-center text-accent">
              <Icon name="search" size={20} />
            </button>
            <input
              aria-label="Поиск товаров"
              className="h-full min-w-0 flex-1 bg-transparent text-sm placeholder:text-muted"
              placeholder="Найти товар..."
              name="q"
              key={query}
              defaultValue={query}
            />
          </Form>
          <div className="ml-auto flex items-center gap-1 lg:ml-0">
            <Link href="/favorites" prefetch={false} aria-label="Избранное" className={round}>
              <Icon name="heart" size={25} />
            </Link>
            <Link href="/cart" prefetch={false} aria-label="Корзина" className={round}>
              <Icon name="cart" size={25} />
            </Link>
            <Link href="/profile" prefetch={false} aria-label="Профиль" className={round}>
              <Icon name="user" size={25} />
            </Link>
          </div>
        </div>
      </header>
    </>
  )
}
