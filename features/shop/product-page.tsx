'use client'

import { Icon } from '@/components/icon'
import { money } from '@/lib/format'
import { primary, secondary, surface } from '@/lib/styles'
import { Photo } from '@/features/catalog/photo'
import { useStore } from '@/features/demo/store'

export function ProductPage() {
  const { favorites, zoom, setZoom, setActiveShop, setMessages, current, go, add, love, requireLogin, here } = useStore()
  return (
    <>
      <button className={`${secondary} mb-5`} onClick={() => go('Каталог')}>
        ← К каталогу
      </button>
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <div className={`${surface} aspect-square overflow-hidden`}>
            <Photo key={current.id} p={current} zoom={zoom} />
          </div>
          <div className="mt-3 flex gap-2">
            <button className={secondary} aria-pressed={!zoom} onClick={() => setZoom(false)}>
              Общий вид
            </button>
            <button className={secondary} aria-pressed={zoom} onClick={() => setZoom(true)}>
              Крупный план
            </button>
          </div>
        </div>
        <div className={`${surface} h-fit p-5 sm:p-7`}>
          <p className="text-sm font-semibold text-accent">{current.shop}</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">{current.name}</h1>
          <p className="mt-3 flex items-center gap-2 text-sm text-muted">
            <span className="text-caramel">
              <Icon name="star" size={18} fill />
            </span>
            {String(current.rating).replace('.', ',')} · Оценок: {current.reviews}
          </p>
          <p className="mt-4 text-3xl font-extrabold text-price">
            {money(current.price)} {current.old && <del className="text-base font-medium text-muted">{money(current.old)}</del>}
          </p>
          <p className="my-4 text-muted">{current.description}</p>
          <div className="flex flex-wrap gap-2">
            <button
              className={primary}
              onClick={async () => {
                if (await add(current.id)) await go('Корзина')
              }}
            >
              Купить
            </button>
            <button
              className={secondary}
              onClick={async () => {
                if (!(await requireLogin(here()))) return
                setActiveShop(current.shop)
                setMessages((prev) => ({ ...prev, [current.shop]: prev[current.shop] || [] }))
                go('Чаты')
              }}
            >
              <Icon name="chat" size={18} />
              Написать продавцу
            </button>
            <button className={secondary} aria-pressed={favorites.includes(current.id)} onClick={() => love(current.id)}>
              <Icon name="heart" size={18} fill={favorites.includes(current.id)} />
              {favorites.includes(current.id) ? 'В избранном' : 'В избранное'}
            </button>
          </div>
          <h2 className="mt-6 text-lg font-bold">Характеристики</h2>
          <p className="mt-2 text-muted">
            Бренд: {current.brand} · Категория: {current.category} · Продавец: {current.shop}
          </p>
          <h2 className="mt-6 text-lg font-bold">Отзывы</h2>
          {current.reviews ? (
            <p className="mt-2 text-muted">«Товар соответствует описанию, покупкой довольна.» — Фарангис</p>
          ) : (
            <p className="mt-2 text-muted">Отзывов пока нет.</p>
          )}
        </div>
      </div>
    </>
  )
}
