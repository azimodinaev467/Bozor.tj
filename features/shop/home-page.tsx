import type { ProductCard, ProductTab, PublicCategory } from '@bozor/shared'
import Link from 'next/link'
import { Icon } from '@/components/icon'
import { CategoryTiles } from '@/features/catalog/category-tiles'
import { ProductGrid } from '@/features/catalog/product-grid'
import { primary } from '@/lib/styles'

const tabs: [ProductTab, string][] = [
  ['hits', 'Хиты'],
  ['new', 'Новинки'],
  ['sale', 'Скидки'],
]
const more = 'flex min-h-11 items-center gap-2 text-sm font-semibold text-brand'

interface Props {
  categories: PublicCategory[]
  products: ProductCard[]
  tab: ProductTab
  seller: boolean
}

export function HomePage({ categories, products, tab, seller }: Props) {
  return (
    <>
      <h1 className="sr-only">Bozor.tj — маркетплейс Таджикистана</h1>
      <section aria-label="Акция" className="relative isolate hidden overflow-hidden rounded-[28px] bg-hero text-header-ink lg:block">
        <img
          src="/bazar/bag-soft.webp"
          alt=""
          loading="lazy"
          fetchPriority="high"
          className="pointer-events-none absolute right-[6%] bottom-0 -z-10 h-full w-auto drop-shadow-[0_16px_16px_var(--color-shadow-strong)]"
        />
        <div className="flex min-h-[220px] flex-col items-start justify-center px-6 py-7 sm:min-h-[320px] sm:px-12 lg:min-h-[380px] lg:px-16">
          <p className="max-w-[10ch] text-[clamp(2rem,5vw,4.2rem)] leading-[1.02] font-extrabold tracking-[-0.03em] sm:max-w-[14ch]">
            Больше возможностей
          </p>
          <p className="mt-2 text-base font-medium sm:mt-4 sm:text-xl">Покупай с комфортом</p>
          <Link
            href="/catalog"
            aria-label="Перейти в каталог"
            className="mt-4 grid size-12 place-items-center rounded-full bg-brand text-white hover:bg-brand-dark sm:mt-6"
          >
            <Icon name="arrow" />
          </Link>
        </div>
      </section>
      {seller && (
        <Link href="/seller" prefetch={false} className={`${primary} mb-5 w-full lg:mt-6 lg:mb-0 lg:w-auto`}>
          <Icon name="box" size={20} />
          Мой магазин
        </Link>
      )}
      <section className="lg:mt-10">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold tracking-tight sm:text-3xl">Категории</h2>
          <Link href="/catalog" className={more}>
            Все категории <Icon name="arrow" size={17} />
          </Link>
        </div>
        <CategoryTiles categories={categories} />
      </section>
      <section
        aria-label="Выгодные покупки"
        className="relative isolate mt-8 overflow-hidden rounded-[28px] bg-hero text-header-ink sm:mt-10"
      >
        <img
          src="/bazar/gift-soft.webp"
          alt=""
          loading="lazy"
          className="pointer-events-none absolute right-2 bottom-1 -z-10 h-[80%] w-auto drop-shadow-[0_12px_12px_var(--color-shadow-strong)] sm:right-[8%] sm:h-[92%]"
        />
        <div className="flex min-h-[190px] flex-col items-start justify-center px-6 py-6 sm:min-h-[240px] sm:px-12">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-header-control px-3 py-1.5 text-sm font-bold text-brand">
            <span className="flex text-accent">
              <Icon name="flame" size={15} />
            </span>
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
          className="absolute right-5 bottom-5 grid size-12 place-items-center rounded-full bg-brand text-white hover:bg-brand-dark"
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
