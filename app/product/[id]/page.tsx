import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ProductView } from '@/features/shop/product-view'
import { ShopFrame } from '@/features/shop/shop-frame'
import { getProduct } from '@/lib/server/catalog'

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct((await params).id)
  return { title: `${product?.title ?? 'Товар не найден'} — Bozor.tj` }
}

export default async function Page({ params }: Props) {
  const product = await getProduct((await params).id)
  if (!product) notFound()
  return (
    <ShopFrame>
      <ProductView product={product} />
    </ShopFrame>
  )
}
