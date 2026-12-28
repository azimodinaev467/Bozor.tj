'use client'

import type { Product } from '@bozor/shared'
import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { BusyButton } from '@/components/busy'
import { Icon } from '@/components/icon'
import { discountOf, money } from '@/lib/format'
import { primary, secondary, surface } from '@/lib/styles'
import { useCartChange, useFavoriteChange, useFavorites } from '@/features/saved/api'
import { useBuyerAction, useNotify } from './notice'
import { ProductReviews } from './product-reviews'

export function ProductView({ product }: { product: Product }) {
  const act = useBuyerAction()
  const notify = useNotify()
  const toCart = useCartChange()
  const toFavorites = useFavoriteChange()
  const liked = useFavorites().data?.some((item) => item.id === product.id) ?? false
  const [photo, setPhoto] = useState(0)
  const { self, pickup } = product.delivery
  return (
    <>
      <Link href={`/category/${product.categorySlug}`} className={`${secondary} mb-5`}>
        ← {product.categoryName}
      </Link>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="min-w-0">
          <div className={`${surface} relative aspect-square overflow-hidden`}>
            {product.photos[photo] && (
              <Image
                src={product.photos[photo]}
                alt={product.title}
                fill
                priority
                sizes="(min-width: 768px) 50vw, 100vw"
                className="object-cover"
              />
            )}
          </div>
          {product.photos.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {product.photos.map((src, i) => (
                <button
                  key={src}
                  aria-label={`Фото ${i + 1}`}
                  aria-pressed={photo === i}
                  onClick={() => setPhoto(i)}
                  className={`relative size-16 cursor-pointer overflow-hidden rounded-2xl border-2 ${photo === i ? 'border-brand' : 'border-line'}`}
                >
                  <Image src={src} alt={`${product.title}, фото ${i + 1}`} fill sizes="64px" className="object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className={`${surface} h-fit min-w-0 p-5 sm:p-7`}>
          <Link href={`/shop/${product.shopSlug}`} className="text-sm font-semibold text-brand underline">
            {product.shopName}
          </Link>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight break-words">{product.title}</h1>
          <p className="mt-4 text-3xl font-extrabold text-brand">
            {money(product.price)}{' '}
            {product.oldPrice !== null && (
              <>
                <del className="text-base font-medium text-muted">{money(product.oldPrice)}</del>{' '}
                <span className="rounded-full bg-brand px-2 py-1 text-sm text-white">−{discountOf(product.price, product.oldPrice)}%</span>
              </>
            )}
          </p>
          <p className="mt-2 text-sm text-muted">
            {product.stock === null ? 'Услуга или товар под заказ' : product.stock ? `В наличии: ${product.stock}` : 'Нет в наличии'}
          </p>
          <p className="my-4 break-words whitespace-pre-line text-muted">{product.description}</p>
          <div className="flex flex-wrap gap-2">
            <BusyButton
              className={primary}
              busy={toCart.isPending}
              disabled={!product.inStock}
              onClick={() => act(() => toCart.mutate({ product, to: 'add' }, { onSuccess: () => notify('Добавлено в корзину') }))}
            >
              Купить
            </BusyButton>
            <button
              className={secondary}
              onClick={() => act(() => notify('Чат открывается после оплаты: кнопка «Написать продавцу» будет на странице заказа'))}
            >
              <Icon name="chat" size={18} />
              Написать продавцу
            </button>
            <button className={secondary} aria-pressed={liked} onClick={() => act(() => toFavorites.mutate({ product, on: !liked }))}>
              <Icon name="heart" size={18} fill={liked} />
              {liked ? 'В избранном' : 'В избранное'}
            </button>
          </div>
          <h2 className="mt-6 text-lg font-bold">Доставка</h2>
          <p className="mt-2 break-words text-muted">
            {[self && `Доставка ${money(self.price)}: ${self.areas}`, pickup && 'Самовывоз'].filter(Boolean).join('. ')}
          </p>
          <ProductReviews productId={product.id} rating={product.rating} />
        </div>
      </div>
    </>
  )
}
