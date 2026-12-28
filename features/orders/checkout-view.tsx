'use client'

import { contactSchema, type CheckoutPreview, type DeliveryType, type User } from '@bozor/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'
import { BusyButton } from '@/components/busy'
import { Empty, LoadError } from '@/components/query-state'
import { ListSkeleton } from '@/components/skeleton'
import { useMe } from '@/features/auth/api'
import { Field, FormError } from '@/features/auth/auth-card'
import { money } from '@/lib/format'
import { primary, surface } from '@/lib/styles'
import { useCheckout, usePreview } from './api'
import { DELIVERY } from './format'

export function CheckoutView() {
  const preview = usePreview()
  const me = useMe()
  if (preview.isError) return <LoadError error={preview.error} retry={() => preview.refetch()} />
  if (!preview.data || !me.data) return <ListSkeleton />
  if (!preview.data.shops.length)
    return (
      <div className="grid justify-items-start gap-3">
        <Empty>В корзине нет товаров, доступных для заказа.</Empty>
        <Link href="/catalog" className={primary}>
          Перейти в каталог
        </Link>
      </div>
    )
  return <CheckoutForm shops={preview.data.shops} user={me.data} />
}

type Contact = z.input<typeof contactSchema>

function CheckoutForm({ shops, user }: { shops: CheckoutPreview['shops']; user: User }) {
  const router = useRouter()
  const checkout = useCheckout()
  // Один ключ на открытую форму: повторное нажатие не создаёт второй заказ.
  const [key] = useState(() => crypto.randomUUID())
  const [chosen, setChosen] = useState<Record<string, DeliveryType>>({})
  const form = useForm<Contact>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: user.name, phone: user.phone.slice(3), address: '' },
  })
  const optionOf = (shop: CheckoutPreview['shops'][number]) =>
    shop.options.find((option) => option.type === chosen[shop.shopId]) ?? shop.options[0]
  const cents = shops.reduce((sum, shop) => sum + Math.round((shop.subtotal + (optionOf(shop)?.price ?? 0)) * 100), 0)
  const needsAddress = shops.some((shop) => optionOf(shop)?.type === 'delivery')
  const lacking = shops.flatMap((shop) => shop.items).filter((item) => item.available !== null && item.qty > item.available)
  const blocked = lacking.length > 0 || shops.some((shop) => !shop.options.length)

  const submit = form.handleSubmit((contact) => {
    if (needsAddress && !contact.address.trim())
      return form.setError('address', { message: 'Укажите адрес доставки' }, { shouldFocus: true })
    checkout.mutate(
      {
        key,
        contact,
        expectedTotal: cents / 100,
        choices: shops.map((shop) => ({ shopId: shop.shopId, type: optionOf(shop)?.type ?? 'pickup' })),
      },
      { onSuccess: (payment) => router.push(`/pay/${payment.checkoutId}`) },
    )
  })

  return (
    <form className="grid gap-3" onSubmit={submit} noValidate>
      {shops.map((shop) => (
        <section key={shop.shopId} className={`${surface} grid gap-3 p-4`}>
          <h2 className="font-extrabold break-words">{shop.shopName}</h2>
          <div className="grid gap-1 text-sm">
            {shop.items.map((item) => (
              <div key={item.productId} className="grid gap-0.5">
                <div className="flex justify-between gap-3">
                  <span className="min-w-0 break-words">
                    {item.title} × {item.qty}
                  </span>
                  <span className="shrink-0">{money((Math.round(item.price * 100) * item.qty) / 100)}</span>
                </div>
                {item.available !== null && item.qty > item.available && (
                  <span className="text-danger">{item.available ? `В наличии только ${item.available}` : 'Товар закончился'}</span>
                )}
              </div>
            ))}
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-semibold">Как получить</legend>
            {shop.options.map((option) => (
              <label key={option.type} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl border border-line px-3 py-2">
                <input
                  type="radio"
                  name={`delivery-${shop.shopId}`}
                  className="size-5 shrink-0 accent-brand"
                  checked={optionOf(shop)?.type === option.type}
                  onChange={() => setChosen({ ...chosen, [shop.shopId]: option.type })}
                />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="font-semibold">{DELIVERY[option.type]}</span>
                  <span className="block text-muted break-words">{option.type === 'delivery' ? option.areas : shop.pickupAddress}</span>
                </span>
                <span className="shrink-0 text-sm font-bold">{option.price ? money(option.price) : 'бесплатно'}</span>
              </label>
            ))}
            {!shop.options.length && <p className="text-sm text-danger">Магазин пока не настроил получение заказов.</p>}
          </fieldset>
        </section>
      ))}

      <section className={`${surface} grid gap-3 p-4`}>
        <h2 className="font-extrabold">Получатель</h2>
        <Field label="Имя" autoComplete="name" error={form.formState.errors.name?.message} {...form.register('name')} />
        <Field label="Телефон" type="tel" autoComplete="tel" error={form.formState.errors.phone?.message} {...form.register('phone')} />
        {needsAddress && (
          <Field
            label="Адрес доставки"
            autoComplete="street-address"
            error={form.formState.errors.address?.message}
            {...form.register('address')}
          />
        )}
      </section>

      <div className={`${surface} grid gap-3 p-4`}>
        <p className="text-xl font-extrabold">К оплате: {money(cents / 100)}</p>
        {shops.length > 1 && <p className="text-sm text-muted">Один платёж, отдельный заказ от каждого магазина.</p>}
        <FormError error={checkout.error} retry={() => void submit()} />
        <BusyButton type="submit" className={primary} disabled={blocked} busy={checkout.isPending || checkout.isSuccess}>
          Перейти к оплате
        </BusyButton>
        {lacking.length > 0 && (
          <Link href="/cart" className="text-sm font-semibold text-brand underline">
            Изменить корзину
          </Link>
        )}
      </div>
    </form>
  )
}
