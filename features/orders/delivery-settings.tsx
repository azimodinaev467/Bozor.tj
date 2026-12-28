'use client'

import { deliveryInputSchema, type DeliveryInput } from '@bozor/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { BusyButton } from '@/components/busy'
import { LoadError, Loading } from '@/components/query-state'
import { Field, FormError } from '@/features/auth/auth-card'
import { primary, surface } from '@/lib/styles'
import { useDelivery, useSaveDelivery } from './api'

export function DeliverySettings() {
  const settings = useDelivery()
  if (!settings.data) return settings.isError ? <LoadError error={settings.error} retry={() => settings.refetch()} /> : <Loading />
  return <DeliveryForm saved={settings.data} />
}

function DeliveryForm({ saved }: { saved: DeliveryInput }) {
  const save = useSaveDelivery()
  const form = useForm<DeliveryInput>({ resolver: zodResolver(deliveryInputSchema), defaultValues: saved })
  const courier = useWatch({ control: form.control, name: 'selfDelivery' })
  const { errors, isDirty } = form.formState
  const submit = form.handleSubmit((input) => save.mutate(input, { onSuccess: () => form.reset(input) }))
  const check = 'flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold'
  return (
    <form className={`${surface} grid gap-3 p-5`} onSubmit={submit} noValidate>
      <h2 className="font-extrabold">Доставка</h2>
      <label className={check}>
        <input type="checkbox" className="size-5 accent-brand" {...form.register('selfDelivery')} />
        Доставляю сам
      </label>
      {courier && (
        <>
          <Field
            label="Цена доставки, смн (пусто — бесплатно)"
            inputMode="decimal"
            error={errors.price?.message}
            {...form.register('price')}
          />
          <Field label="Районы доставки" error={errors.areas?.message} {...form.register('areas')} />
        </>
      )}
      <label className={check}>
        <input type="checkbox" className="size-5 accent-brand" {...form.register('pickup')} />
        Самовывоз
      </label>
      {errors.pickup && <p className="text-sm text-danger">{errors.pickup.message}</p>}
      <FormError error={save.error} retry={() => void submit()} />
      <BusyButton type="submit" className={primary} busy={save.isPending}>
        Сохранить доставку
      </BusyButton>
      {save.isSuccess && !isDirty && (
        <p role="status" className="text-sm font-semibold">
          Сохранено
        </p>
      )}
    </form>
  )
}
