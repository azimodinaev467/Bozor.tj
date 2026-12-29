'use client'

import { loginCodeSchema, loginSchema, loginStepSchema } from '@bozor/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import Link from 'next/link'
import { BusyButton } from '@/components/busy'
import { useForm } from 'react-hook-form'
import { primary } from '@/lib/styles'
import { api } from './api'
import { AuthCard, Field, FormError } from './auth-card'

export function LoginForm({ next, required }: { next: string; required: boolean }) {
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { phone: '', password: '' } })
  const codeForm = useForm({ resolver: zodResolver(loginCodeSchema), defaultValues: { code: '' } })
  const login = useMutation({
    mutationFn: (values: { phone: string; password: string }) => api('/auth/login', values),
    onSuccess: (data) => {
      if (!loginStepSchema.safeParse(data).success) window.location.assign(next)
    },
  })
  const confirm = useMutation({
    mutationFn: (values: { code: string }) => api('/auth/login/code', values),
    onSuccess: () => window.location.assign(next),
  })
  const needsCode = loginStepSchema.safeParse(login.data).success
  if (needsCode)
    return (
      <AuthCard title="Вход">
        <p role="status" className="rounded-2xl bg-soft px-4 py-3 text-sm font-semibold text-brand">
          По этому номеру было слишком много попыток входа. Если пароль верный, мы отправили SMS с кодом.
        </p>
        <form className="grid gap-4" noValidate onSubmit={codeForm.handleSubmit((values) => confirm.mutate(values))}>
          <Field
            label="Код из SMS"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            error={codeForm.formState.errors.code?.message}
            {...codeForm.register('code')}
          />
          <FormError error={confirm.error} retry={() => confirm.variables && confirm.mutate(confirm.variables)} />
          <BusyButton className={primary} busy={confirm.isPending || confirm.isSuccess}>
            Войти
          </BusyButton>
        </form>
        <button type="button" className="text-left text-sm font-semibold text-brand underline" onClick={() => login.reset()}>
          Назад
        </button>
        <Link href="/reset-password" className="text-sm font-semibold text-brand underline">
          Забыли пароль?
        </Link>
      </AuthCard>
    )
  return (
    <AuthCard title="Вход">
      {required && (
        <p role="status" className="rounded-2xl bg-soft px-4 py-3 text-sm font-semibold text-brand">
          Войдите, чтобы продолжить
        </p>
      )}
      <form className="grid gap-4" noValidate onSubmit={handleSubmit((values) => login.mutate(values))}>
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
          autoComplete="current-password"
          error={formState.errors.password?.message}
          {...register('password')}
        />
        <FormError error={login.error} retry={() => login.variables && login.mutate(login.variables)} />
        <BusyButton className={primary} busy={login.isPending || (login.isSuccess && !needsCode)}>
          Войти
        </BusyButton>
      </form>
      <Link href="/reset-password" className="text-sm font-semibold text-brand underline">
        Забыли пароль?
      </Link>
      <p className="text-sm text-muted">
        Нет аккаунта?{' '}
        <Link href={`/register?next=${encodeURIComponent(next)}`} className="font-semibold text-brand underline">
          Зарегистрироваться
        </Link>
      </p>
      <p className="text-sm text-muted">
        У вас есть магазин?{' '}
        <Link href="/register?next=%2Fprofile%2Fshop" className="font-semibold text-brand underline">
          Открыть магазин
        </Link>
      </p>
    </AuthCard>
  )
}
