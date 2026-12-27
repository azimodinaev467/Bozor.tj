import type { ProductCard, ProductTab, PublicCategory } from '@bozor/shared'
import Link from 'next/link'
import { Icon } from '@/components/icon'
import { CategoryTiles } from '@/features/catalog/category-tiles'
import { ProductGrid } from '@/features/catalog/product-grid'

const tabs: [ProductTab, string][] = [
  ['hits', 'Хиты'],
  ['new', 'Новинки'],
  ['sale', 'Скидки'],
]
const more = 'flex min-h-11 items-center gap-2 text-sm font-semibold text-price'

export function HomePage({ categories, products, tab }: { categories: PublicCategory[]; products: ProductCard[]; tab: ProductTab }) {
  return (
    <>
      <h1 className="sr-only">Bozor.tj — маркетплейс Таджикистана</h1>
      <section aria-label="Акция" className="relative isolate hidden overflow-hidden rounded-[28px] bg-tan text-white lg:block">
        <img
          src="/bazar/banner1.webp"
          alt=""
          loading="lazy"
          fetchPriority="high"
          className="absolute inset-0 -z-10 h-full w-full object-cover object-[80%_50%]"
        />
        <div className="flex min-h-[220px] flex-col items-start justify-center px-6 py-7 sm:min-h-[320px] sm:px-12 lg:min-h-[380px] lg:px-16">
          <p className="max-w-[10ch] text-[clamp(2rem,5vw,4.2rem)] leading-[1.02] font-extrabold tracking-[-0.03em] drop-shadow-sm sm:max-w-[14ch]">
            Больше возможностей
          </p>
          <p className="mt-2 text-base font-medium sm:mt-4 sm:text-xl">Покупай с комфортом</p>
          <Link
            href="/catalog"
            aria-label="Перейти в каталог"
            className="mt-4 grid size-12 place-items-center rounded-full bg-[#fbeedc] text-accent hover:bg-surface sm:mt-6"
          >
            <Icon name="arrow" />
          </Link>
        </div>
      </section>
      <section className="lg:mt-10">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold tracking-tight sm:text-3xl">Категории</h2>
          <Link href="/catalog" className={more}>
            Все категории <Icon name="arrow" size={17} />
          </Link>
        </div>
        <CategoryTiles categories={categories} />
      </section>
      <section aria-label="Выгодные покупки" className="relative isolate mt-8 overflow-hidden rounded-[28px] bg-[#f0c9a0] sm:mt-10">
        <img
          src="/bazar/banner2.webp"
          alt=""
          loading="lazy"
          className="absolute inset-0 -z-10 h-full w-full object-cover object-[85%_50%]"
        />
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
        <Link
          href="/catalog?tab=sale"
          aria-label="Смотреть скидки"
          className="absolute right-5 bottom-5 grid size-12 place-items-center rounded-full bg-[#fbeedc] text-accent hover:bg-surface"
        >
          <Icon name="arrow" />
        </Link>
      </section>
      <section className="mt-8 sm:mt-10">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Популярные товары</h2>
          <Link href="/catalog" className={more}>
            Все товары <Icon name="arrow" size={17} />
          </Link>
        </div>
        <div className="mb-4 flex flex-wrap gap-2" aria-label="Подборки">
          {tabs.map(([value, label]) => (
            <Link
              key={value}
              href={`/?tab=${value}`}
              scroll={false}
              aria-current={tab === value ? 'true' : undefined}
              className={`flex min-h-11 items-center rounded-full px-5 text-sm font-semibold ${tab === value ? 'bg-brand text-white' : 'border border-line bg-surface hover:bg-soft'}`}
            >
              {label}
            </Link>
          ))}
        </div>
        <ProductGrid list={products} />
      </section>
    </>
  )
}
