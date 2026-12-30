'use client'

import Link from 'next/link'
import { Avatar } from '@/components/avatar'
import { Icon } from '@/components/icon'
import { Logo } from '@/components/logo'
import { UnreadBadge } from '@/features/chat/badge'
import { useMe } from '@/features/auth/api'
import Form from 'next/form'
import { usePathname } from 'next/navigation'
import { wrap } from '@/lib/styles'
import { deskNav, isCurrent, isPublic } from './nav'

const round = 'grid size-11 cursor-pointer place-items-center rounded-full hover:bg-header-active'
const searchFocus = 'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-brand'

export function ShopHeader({ query = '' }: { query?: string }) {
  const pathname = usePathname()
  const user = useMe().data
  const signedIn = !!user
  const home = pathname === '/'
  return (
    <>
      <header
        className={`relative isolate overflow-hidden rounded-b-[28px] text-header-ink lg:hidden ${home ? 'h-[300px] bg-hero' : 'bg-header'}`}
      >
        <div className={`grid gap-3 px-4 pt-4 ${home ? '' : 'pb-5'}`}>
          <div className="flex items-center justify-between">
            <Link
              href="/"
              aria-label="Bozor.tj — главная"
              className="flex min-h-11 items-center text-[22px] leading-none font-extrabold tracking-[-0.04em]"
            >
              Bozor<span>.tj</span>
            </Link>
            <div className="flex items-center gap-1">
              <Link href="/profile/notifications" prefetch={signedIn} aria-label="Уведомления" className={round}>
                <Icon name="bell" size={24} />
              </Link>
              {user && (
                <Link href="/profile" aria-label="Профиль" className={round}>
                  <Avatar name={user.name} src={user.avatar} />
                </Link>
              )}
            </div>
          </div>
          <Form
            action="/search"
            role="search"
            className={`flex h-11 items-center gap-2 rounded-full bg-header-control pr-4 pl-1 text-ink ${searchFocus}`}
          >
            <button aria-label="Найти" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-header-ink">
              <Icon name="search" size={20} />
            </button>
            <input
              aria-label="Поиск товаров"
              className="h-full min-w-0 flex-1 bg-transparent text-sm placeholder:text-muted focus-visible:outline-none"
              placeholder="Найти товар..."
              name="q"
              key={query}
              defaultValue={query}
            />
          </Form>
          {home && (
            <>
              <div className="mt-3 justify-self-start">
                <p className="text-[26px] leading-[1.15] font-bold">
                  Больше
                  <br />
                  возможностей
                </p>
                <p className="mt-2 text-[13px] font-medium">Покупай с комфортом</p>
                <Link
                  href="/catalog"
                  aria-label="Перейти в каталог"
                  className="mt-3 grid size-9 place-items-center rounded-full bg-brand text-white"
                >
                  <Icon name="arrow" size={18} />
                </Link>
              </div>
              <img
                src="/bazar/bag-soft.webp"
                alt=""
                className="pointer-events-none absolute right-4 bottom-4 h-[140px] w-auto drop-shadow-[0_10px_10px_var(--color-shadow-strong)]"
              />
            </>
          )}
        </div>
      </header>
      <header className="hidden bg-header text-header-ink lg:block">
        <div className={`${wrap} flex flex-wrap items-center gap-x-4 gap-y-2 pt-4 pb-5 lg:flex-nowrap lg:gap-x-8 lg:py-4`}>
          <Link href="/" prefetch aria-label="Bozor.tj — главная">
            <Logo />
          </Link>
          <nav aria-label="Основное меню" className="hidden items-center gap-1 lg:flex">
            {deskNav.map(([label, href]) => (
              <Link
                key={href}
                href={href}
                prefetch={signedIn || isPublic(href)}
                aria-current={isCurrent(pathname, href) ? 'page' : undefined}
                className={`flex min-h-11 items-center rounded-2xl px-3 text-sm font-semibold ${isCurrent(pathname, href) ? 'bg-brand text-white' : 'hover:bg-header-active'}`}
              >
                {label}
                {href === '/chats' && <UnreadBadge side="mine" className="ml-1" />}
              </Link>
            ))}
          </nav>
          <Form
            action="/search"
            role="search"
            className={`order-3 flex h-12 w-full min-w-0 items-center gap-2 rounded-full bg-header-control px-4 text-ink lg:order-none lg:max-w-xl lg:flex-1 ${searchFocus}`}
          >
            <button aria-label="Найти" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-header-ink">
              <Icon name="search" size={20} />
            </button>
            <input
              aria-label="Поиск товаров"
              className="h-full min-w-0 flex-1 bg-transparent text-sm placeholder:text-muted focus-visible:outline-none"
              placeholder="Найти товар..."
              name="q"
              key={query}
              defaultValue={query}
            />
          </Form>
          <div className="ml-auto flex items-center gap-1 lg:ml-0">
            <Link href="/favorites" prefetch={signedIn} aria-label="Избранное" className={round}>
              <Icon name="heart" size={25} />
            </Link>
            <Link href="/cart" prefetch={signedIn} aria-label="Корзина" className={round}>
              <Icon name="cart" size={25} />
            </Link>
            <Link href="/profile" prefetch={signedIn} aria-label="Профиль" className={round}>
              {user ? <Avatar name={user.name} src={user.avatar} /> : <Icon name="user" size={25} />}
            </Link>
          </div>
        </div>
      </header>
    </>
  )
}
