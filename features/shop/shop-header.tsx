'use client'

import { Icon } from '@/components/icon'
import { Logo } from '@/components/logo'
import { wrap } from '@/lib/styles'
import { deskNav } from '@/features/demo/seed'
import { useStore } from '@/features/demo/store'

export function ShopHeader() {
  const { page, favorites, setTab, query, setQuery, setSearch, setCategory, setNotice, setProfileTab, count, go, cat } = useStore()
  return (
    <>
      <header
        className={`relative isolate overflow-hidden rounded-b-[28px] bg-[#c48b58] text-white lg:hidden ${page === 'Главная' ? 'h-[300px]' : ''}`}
      >
        <img src="/bazar/banner1-waves.webp" alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
        <div className={`grid gap-3 px-4 pt-4 ${page === 'Главная' ? '' : 'pb-5'}`}>
          <div className="flex items-center justify-between">
            <button
              aria-label="Bozor.tj — главная"
              onClick={() => go('Главная')}
              className="min-h-11 cursor-pointer text-[22px] leading-none font-extrabold tracking-[-0.04em]"
            >
              Bozor<span className="text-[#f6e0c0]">.tj</span>
            </button>
            <button
              aria-label="Уведомления"
              onClick={() => setNotice('Новых уведомлений нет')}
              className="grid size-11 cursor-pointer place-items-center rounded-full hover:bg-white/20"
            >
              <Icon name="bell" size={24} />
            </button>
          </div>
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault()
              setSearch(query.trim())
              setCategory('')
              setTab('')
              go('Каталог')
            }}
            className="flex h-11 items-center gap-2 rounded-full bg-[#fbeedc] pr-4 pl-1 text-ink"
          >
            <button aria-label="Найти" className="grid size-11 shrink-0 cursor-pointer place-items-center text-accent">
              <Icon name="search" size={20} />
            </button>
            <input
              aria-label="Поиск товаров"
              className="h-full min-w-0 flex-1 bg-transparent text-sm placeholder:text-muted"
              placeholder="Найти товар..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </form>
          {page === 'Главная' && (
            <>
              <div className="mt-3 justify-self-start drop-shadow-[0_2px_6px_rgba(59,36,21,.45)]">
                <h1 className="text-[26px] leading-[1.15] font-bold">
                  Больше
                  <br />
                  возможностей
                </h1>
                <p className="mt-2 text-[13px] font-medium">Покупай с комфортом</p>
                <button
                  onClick={() => cat()}
                  aria-label="Перейти в каталог"
                  className="mt-3 grid size-9 cursor-pointer place-items-center rounded-full bg-[#fbeedc] text-accent"
                >
                  <Icon name="arrow" size={18} />
                </button>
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
          <Logo onClick={() => go('Главная')} />
          <nav aria-label="Основное меню" className="hidden items-center gap-1 lg:flex">
            {deskNav.map(([label, target]) => (
              <button
                key={label}
                aria-current={page === target ? 'page' : undefined}
                onClick={() => (target === 'Каталог' ? cat() : go(target))}
                className={`relative min-h-11 cursor-pointer rounded-2xl px-3 text-sm font-semibold hover:bg-white/20 ${page === target ? 'bg-white/25' : ''}`}
              >
                {label}
                {target === 'Корзина' && count > 0 && (
                  <span className="ml-1.5 rounded-full bg-white px-1.5 text-xs font-bold text-accent">{count}</span>
                )}
              </button>
            ))}
          </nav>
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault()
              setSearch(query.trim())
              setCategory('')
              setTab('')
              go('Каталог')
            }}
            className="order-3 flex h-12 w-full min-w-0 items-center gap-2 rounded-full bg-[#fbeedc] px-4 text-ink lg:order-none lg:max-w-xl lg:flex-1"
          >
            <button aria-label="Найти" className="grid size-11 shrink-0 cursor-pointer place-items-center text-accent">
              <Icon name="search" size={20} />
            </button>
            <input
              aria-label="Поиск товаров"
              className="h-full min-w-0 flex-1 bg-transparent text-sm placeholder:text-muted"
              placeholder="Найти товар..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </form>
          <div className="ml-auto flex items-center gap-1 lg:ml-0">
            <button
              aria-label="Избранное"
              onClick={() => go('Избранное')}
              className="relative grid size-11 cursor-pointer place-items-center rounded-full hover:bg-white/20"
            >
              <Icon name="heart" size={25} />
              {favorites.length > 0 && (
                <span className="absolute top-0 right-0 min-w-5 rounded-full bg-white px-1 text-center text-xs font-bold text-accent">
                  {favorites.length}
                </span>
              )}
            </button>
            <button
              aria-label="Корзина"
              onClick={() => go('Корзина')}
              className="relative grid size-11 cursor-pointer place-items-center rounded-full hover:bg-white/20"
            >
              <Icon name="cart" size={25} />
              {count > 0 && (
                <span className="absolute top-0 right-0 min-w-5 rounded-full bg-white px-1 text-center text-xs font-bold text-accent">
                  {count}
                </span>
              )}
            </button>
            <button
              aria-label="Профиль"
              onClick={() => {
                setProfileTab('Заказы')
                go('Профиль')
              }}
              className="grid size-11 cursor-pointer place-items-center rounded-full hover:bg-white/20"
            >
              <Icon name="user" size={25} />
            </button>
          </div>
        </div>
      </header>
    </>
  )
}
