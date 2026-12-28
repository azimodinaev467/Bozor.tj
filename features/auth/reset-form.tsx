'use client'

import { phoneInputSchema, resetPasswordSchema } from '@bozor/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import Link from 'next/link'
import { BusyButton } from '@/components/busy'
import { useForm } from 'react-hook-form'
import { primary, secondary } from '@/lib/styles'
import { api } from './api'
import { AuthCard, Field, FormError } from './auth-card'
import { useCode } from './use-code'

export function ResetForm() {
  const { register, handleSubmit, formState, trigger, getValues } = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { phone: '', password: '', code: '' },
  })
  const code = useCode('reset_password')
  const reset = useMutation({
    mutationFn: (values: { phone: string; password: string; code: string }) => api('/auth/reset-password', values),
  })
  const requestCode = async () => {
    if (await trigger(['phone'])) code.send.mutate(phoneInputSchema.parse(getValues('phone')))
  }
  const submit = handleSubmit((values) => reset.mutate(values))

  if (reset.isSuccess)
    return (
      <AuthCard title="Пароль изменён">
        <p className="text-sm text-muted">Все прежние входы завершены.</p>
        <Link href="/login" className={primary}>
          Войти
        </Link>
      </AuthCard>
    )
  return (
    <AuthCard title="Восстановление пароля">
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(event) => {
          if (code.sent) return submit(event)
          event.preventDefault()
          return requestCode()
        }}
      >
        <Field
          label="Телефон"
          type="tel"
          autoComplete="tel"
          placeholder="+992"
          error={formState.errors.phone?.message}
          {...register('phone')}
        />
        {code.sent && (
          <>
            <p className="text-sm text-muted">Если этот номер зарегистрирован, на него отправлен код.</p>
            <Field
              label="Код из SMS"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              error={formState.errors.code?.message}
              {...register('code')}
            />
            <Field
              label="Новый пароль"
              type="password"
              autoComplete="new-password"
              error={formState.errors.password?.message}
              {...register('password')}
            />
          </>
        )}
        <FormError
          error={reset.error ?? code.send.error}
          retry={() => {
            if (reset.error) reset.mutate(reset.variables)
            else if (code.send.variables) code.send.mutate(code.send.variables)
          }}
        />
        <BusyButton className={primary} busy={reset.isPending || (!code.sent && code.send.isPending)} disabled={code.send.isPending}>
          {code.sent ? 'Сменить пароль' : 'Получить код'}
        </BusyButton>
        {code.sent && (
          <BusyButton type="button" className={secondary} busy={code.send.isPending} disabled={code.left > 0} onClick={requestCode}>
            {code.left > 0 ? `Отправить снова через ${code.left} с` : 'Отправить код снова'}
          </BusyButton>
        )}
      </form>
      <Link href="/login" className="text-sm font-semibold text-brand underline">
        Назад ко входу
      </Link>
    </AuthCard>
  )
}
