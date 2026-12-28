'use client'

import { nameSchema, passwordSchema, phoneInputSchema, registerSchema } from '@bozor/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import Link from 'next/link'
import { BusyButton } from '@/components/busy'
import { useForm } from 'react-hook-form'
import { primary, secondary } from '@/lib/styles'
import { api } from './api'
import { AuthCard, Field, FormError } from './auth-card'
import { useCode } from './use-code'

export function RegisterForm({ next }: { next: string }) {
  const { register, handleSubmit, formState, trigger, getValues } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', phone: '', password: '', code: '' },
  })
  const code = useCode('register')
  const create = useMutation({
    mutationFn: (values: { name: string; phone: string; password: string; code: string }) => api('/auth/register', values),
    onSuccess: () => window.location.assign(next),
  })
  const requestCode = async () => {
    if (!(await trigger(['name', 'phone', 'password']))) return
    const values = getValues()
    nameSchema.parse(values.name)
    passwordSchema.parse(values.password)
    code.send.mutate(phoneInputSchema.parse(values.phone))
  }
  const submit = handleSubmit((values) => create.mutate(values))
  return (
    <AuthCard title="Регистрация">
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(event) => {
          if (code.sent) return submit(event)
          event.preventDefault()
          return requestCode()
        }}
      >
        <Field label="Имя" autoComplete="name" error={formState.errors.name?.message} {...register('name')} />
        <Field
          label="Телефон"
          type="tel"
          autoComplete="tel"
          placeholder="+992"
          error={formState.errors.phone?.message}
          {...register('phone')}
        />
        <Field
          label="Пароль"
          type="password"
          autoComplete="new-password"
          error={formState.errors.password?.message}
          {...register('password')}
        />
        {code.sent && (
          <Field
            label="Код из SMS"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            error={formState.errors.code?.message}
            {...register('code')}
          />
        )}
        <FormError
          error={create.error ?? code.send.error}
          retry={() => {
            if (create.error) create.mutate(create.variables)
            else if (code.send.variables) code.send.mutate(code.send.variables)
          }}
        />
        <BusyButton
          className={primary}
          busy={create.isPending || create.isSuccess || (!code.sent && code.send.isPending)}
          disabled={code.send.isPending}
        >
          {code.sent ? 'Зарегистрироваться' : 'Получить код'}
        </BusyButton>
        {code.sent && (
          <BusyButton type="button" className={secondary} busy={code.send.isPending} disabled={code.left > 0} onClick={requestCode}>
            {code.left > 0 ? `Отправить снова через ${code.left} с` : 'Отправить код снова'}
          </BusyButton>
        )}
      </form>
      <p className="text-sm text-muted">
        Уже есть аккаунт?{' '}
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="font-semibold text-brand underline">
          Войти
        </Link>
      </p>
    </AuthCard>
  )
}
