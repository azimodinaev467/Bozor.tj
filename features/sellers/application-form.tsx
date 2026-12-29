'use client'

import { applicationInputSchema, LOGO_MAX_BYTES, type Application } from '@bozor/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import Link from 'next/link'
import { useState, type InputHTMLAttributes, type Ref } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { shrinkPhoto } from '@/lib/image'
import { field, primary, surface } from '@/lib/styles'
import { Field, FormError } from '@/features/auth/auth-card'
import { LoadError, Loading } from '@/components/query-state'
import { BusyButton, UploadProgress } from '@/components/busy'
import { FilePicker } from '@/components/file-picker'
import { useCategories, useSubmitApplication } from './api'

function Check({ label, ...input }: InputHTMLAttributes<HTMLInputElement> & { label: React.ReactNode; ref?: Ref<HTMLInputElement> }) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
      <input type="checkbox" className="size-5 shrink-0 accent-[var(--color-brand)]" {...input} />
      <span>{label}</span>
    </label>
  )
}

export function ApplicationForm({ previous, phone }: { previous: Application | null; phone: string }) {
  const categories = useCategories()
  const submit = useSubmitApplication()
  const [logo, setLogo] = useState<File>()
  const tooBig = logo && logo.size > LOGO_MAX_BYTES
  const { register, handleSubmit, formState, control } = useForm({
    resolver: zodResolver(applicationInputSchema),
    defaultValues: {
      shopName: previous?.shopName ?? '',
      categoryId: previous?.categoryId ?? '',
      city: previous?.city ?? '',
      address: previous?.address ?? '',
      phone: `+${previous?.phone ?? phone}`,
      description: previous?.description ?? '',
      selfDelivery: Boolean(previous?.delivery.self),
      deliveryPrice: previous?.delivery.self?.price.toString() ?? '',
      deliveryAreas: previous?.delivery.self?.areas ?? '',
      pickup: previous?.delivery.pickup ?? false,
      rulesAccepted: false,
    },
  })
  const selfDelivery = useWatch({ control, name: 'selfDelivery' })
  const { errors } = formState
  if (categories.isPending) return <Loading />
  if (categories.isError) return <LoadError error={categories.error} retry={() => categories.refetch()} />

  return (
    <form
      noValidate
      className={`${surface} grid gap-4 p-5`}
      onSubmit={handleSubmit((data) => {
        if (!tooBig) submit.mutate({ data, logo })
      })}
    >
      <Field label="Название магазина" error={errors.shopName?.message} {...register('shopName')} />
      <label className="grid gap-1 text-sm font-semibold">
        Категория
        <select className={field} aria-invalid={Boolean(errors.categoryId)} {...register('categoryId')}>
          <option value="">Выберите</option>
          {categories.data.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {errors.categoryId && <span className="font-normal text-danger">{errors.categoryId.message}</span>}
      </label>
      <Field label="Город" error={errors.city?.message} {...register('city')} />
      <Field label="Адрес" error={errors.address?.message} {...register('address')} />
      <Field label="Телефон магазина" type="tel" error={errors.phone?.message} {...register('phone')} />
      <label className="grid gap-1 text-sm font-semibold">
        Описание
        <textarea rows={4} className={`${field} py-2`} aria-invalid={Boolean(errors.description)} {...register('description')} />
        {errors.description && <span className="font-normal text-danger">{errors.description.message}</span>}
      </label>
      <div className="grid gap-2">
        <p className="text-lg font-bold">Логотип (необязательно)</p>
        <FilePicker
          photos={logo ? [logo] : []}
          max={1}
          locked={submit.isPending}
          hint="Нажмите, чтобы добавить фото магазина. Можно не добавлять."
          onChange={({ photos: [file] }) => {
            setLogo(file)
            // Пока фото уменьшается, человек мог выбрать другое: тогда результат не нужен.
            if (file) void shrinkPhoto(file).then((small) => setLogo((current) => (current === file ? small : current)))
          }}
        />
        {tooBig && <p className="text-base font-semibold text-danger">Фото слишком большое. Выберите другое.</p>}
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-semibold">Доставка</legend>
        <Check label="Сам доставляю" {...register('selfDelivery')} />
        {selfDelivery && (
          <>
            <Field label="Цена доставки, смн" inputMode="decimal" error={errors.deliveryPrice?.message} {...register('deliveryPrice')} />
            <Field label="Районы доставки" error={errors.deliveryAreas?.message} {...register('deliveryAreas')} />
          </>
        )}
        <Check label="Самовывоз" {...register('pickup')} />
        {errors.pickup && <span className="text-sm text-danger">{errors.pickup.message}</span>}
      </fieldset>
      <div>
        <Check
          label={
            <>
              Согласен с{' '}
              <Link href="/rules" target="_blank" className="text-brand underline">
                правилами для продавцов
              </Link>
            </>
          }
          {...register('rulesAccepted')}
        />
        {errors.rulesAccepted && <span className="text-sm text-danger">{errors.rulesAccepted.message}</span>}
      </div>
      <UploadProgress percent={submit.percent} />
      <FormError error={submit.error} retry={() => submit.variables && submit.mutate(submit.variables)} />
      <BusyButton className={primary} busy={submit.isPending}>
        Отправить на проверку
      </BusyButton>
    </form>
  )
}
