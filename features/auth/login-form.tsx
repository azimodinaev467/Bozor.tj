'use client'

import { loginCodeSchema, loginSchema, loginStepSchema, loginTotpSchema } from '@bozor/shared'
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
    onSuccess: (data) => {
      if (!loginStepSchema.safeParse(data).success) window.location.assign(next)
    },
  })
  const totpForm = useForm({ resolver: zodResolver(loginTotpSchema), defaultValues: { code: '' } })
  const totp = useMutation({
    mutationFn: (values: { code: string }) => api('/auth/login/totp', values),
    onSuccess: () => window.location.assign(next),
  })
  // После SMS может понадобиться ещё код из приложения. Когда вход уже выполнен, остаёмся на той же форме:
  // иначе на миг вернулась бы первая, пока браузер открывает следующую страницу.
  const stepOf = (data: unknown) => loginStepSchema.safeParse(data).data?.step
  const step = stepOf(confirm.data) ?? stepOf(login.data)
  const back = () => {
    for (const request of [login, confirm, totp]) request.reset()
    codeForm.reset()
    totpForm.reset()
  }
  if (step === 'totp')
    return (
      <AuthCard title="Вход">
        <p role="status" className="rounded-2xl bg-soft px-4 py-3 text-sm font-semibold text-brand">
          Введите код из приложения-аутентификатора. Нет телефона под рукой — введите запасной код.
        </p>
        <form className="grid gap-4" noValidate onSubmit={totpForm.handleSubmit((values) => totp.mutate(values))}>
          <Field
            label="Код из приложения"
            autoComplete="one-time-code"
            maxLength={12}
            error={totpForm.formState.errors.code?.message}
            {...totpForm.register('code')}
          />
          <FormError error={totp.error} retry={() => totp.variables && totp.mutate(totp.variables)} />
          <BusyButton className={primary} busy={totp.isPending || totp.isSuccess}>
            Войти
          </BusyButton>
        </form>
        <button type="button" className="text-left text-sm font-semibold text-brand underline" onClick={back}>
          Назад
        </button>
      </AuthCard>
    )
  if (step === 'code')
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
        <button type="button" className="text-left text-sm font-semibold text-brand underline" onClick={back}>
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
        <BusyButton className={primary} busy={login.isPending || login.isSuccess}>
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
