'use client'

import { Icon } from '@/components/icon'
import { ProductGrid } from '@/features/catalog/product-grid'
import { CategoryTiles } from '@/features/catalog/category-tiles'
import { useStore } from '@/features/demo/store'

export function HomePage() {
  const { tab, setTab, cat, visible, collection } = useStore()
  const tabs = ['Хиты', 'Новинки', 'Скидки']
  return (
    <>
      <section aria-label="Акция" className="relative isolate hidden overflow-hidden rounded-[28px] bg-tan text-white lg:block">
        <img src="/bazar/banner1.webp" alt="" className="absolute inset-0 -z-10 h-full w-full object-cover object-[80%_50%]" />
        <div className="flex min-h-[220px] flex-col items-start justify-center px-6 py-7 sm:min-h-[320px] sm:px-12 lg:min-h-[380px] lg:px-16">
          <h1 className="max-w-[10ch] text-[clamp(2rem,5vw,4.2rem)] leading-[1.02] font-extrabold tracking-[-0.03em] drop-shadow-sm sm:max-w-[14ch]">
            Больше возможностей
          </h1>
          <p className="mt-2 text-base font-medium sm:mt-4 sm:text-xl">Покупай с комфортом</p>
          <button
            onClick={() => cat()}
            aria-label="Перейти в каталог"
            className="mt-4 grid size-12 cursor-pointer place-items-center rounded-full bg-[#fbeedc] text-accent hover:bg-white sm:mt-6"
          >
            <Icon name="arrow" />
          </button>
        </div>
      </section>
      <section className="lg:mt-10">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold tracking-tight sm:text-3xl">Категории</h2>
          <button onClick={() => cat()} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-price">
            Все категории <Icon name="arrow" size={17} />
          </button>
        </div>
        <CategoryTiles />
      </section>
      <section aria-label="Выгодные покупки" className="relative isolate mt-8 overflow-hidden rounded-[28px] bg-[#f0c9a0] sm:mt-10">
        <img src="/bazar/banner2.webp" alt="" className="absolute inset-0 -z-10 h-full w-full object-cover object-[85%_50%]" />
        <div className="flex min-h-[190px] flex-col items-start justify-center px-6 py-6 sm:min-h-[240px] sm:px-12">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1.5 text-sm font-bold text-white">
            <Icon name="flame" size={15} />
            Суперцена
          </span>
          <h2 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            Выгодные
            <br />
            покупки
          </h2>
          <p className="mt-1 font-medium">Только сегодня</p>
        </div>
        <button
          onClick={() => cat('', 'Скидки')}
          aria-label="Смотреть скидки"
          className="absolute right-5 bottom-5 grid size-12 cursor-pointer place-items-center rounded-full bg-[#fbeedc] text-accent hover:bg-white"
        >
          <Icon name="arrow" />
        </button>
      </section>
      <section className="mt-8 sm:mt-10">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Популярные товары</h2>
          <button onClick={() => cat()} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-price">
            Все товары <Icon name="arrow" size={17} />
          </button>
        </div>
        <div className="mb-4 flex flex-wrap gap-2" aria-label="Подборки">
          {tabs.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              aria-pressed={(tab || 'Хиты') === t}
              className={`min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold ${(tab || 'Хиты') === t ? 'bg-brand text-white' : 'border border-line bg-surface hover:bg-soft'}`}
            >
              {t}
            </button>
          ))}
        </div>
        {<ProductGrid list={visible.filter(collection).slice(0, 4)} />}
      </section>
    </>
  )
}
