'use client'

import type { User } from '@bozor/shared'
import { useMutation } from '@tanstack/react-query'
import Link from 'next/link'
import { BusyButton } from '@/components/busy'
import { primary, surface } from '@/lib/styles'
import { api } from './api'
import { FormError } from './auth-card'

// Вместо «нет доступа»: администратор вошёл, но без второго кода прав у него нет.
export function SecondFactorNeeded({ kind }: { kind: NonNullable<User['secondFactor']> }) {
  // Вошедшего на страницу входа не пускают, поэтому сначала выход.
  const relogin = useMutation({
    mutationFn: () => api('/auth/logout', {}),
    onSuccess: () => window.location.assign('/login?next=/admin'),
  })
  return (
    <div className="grid min-h-screen place-items-center bg-canvas p-4 text-ink">
      <div className={`${surface} grid w-full max-w-md gap-4 p-6 sm:p-8`}>
        <p className="text-sm font-semibold text-brand">Админ-панель</p>
        <h1 className="text-2xl font-extrabold">{kind === 'setup' ? 'Включите второй код' : 'Войдите заново'}</h1>
        {kind === 'setup' ? (
          <>
            <p className="text-sm text-muted">
              Панель открывается только со вторым кодом из приложения на телефоне. Включить его можно только на сервере:
            </p>
            <ol className="grid list-decimal gap-2 pl-5 text-sm">
              <li>Откройте терминал на сервере в папке проекта.</li>
              <li>
                Выполните команду и введите свой телефон:
                <code className="mt-1 block w-fit rounded-lg bg-soft px-2 py-1 font-semibold">npm run admin:2fa -w backend</code>
              </li>
              <li>Отсканируйте QR приложением (Google Authenticator, Aegis или 2FAS) и введите код из него.</li>
              <li>Запишите запасные коды на бумаге: они покажутся один раз.</li>
              <li>Вернитесь сюда и войдите заново.</li>
            </ol>
          </>
        ) : (
          <p className="text-sm text-muted">
            Второй код уже включён, а этот вход был сделан без него. Войдите заново и введите код из приложения.
          </p>
        )}
        <FormError error={relogin.error} />
        <BusyButton className={primary} busy={relogin.isPending || relogin.isSuccess} onClick={() => relogin.mutate()}>
          Войти заново
        </BusyButton>
        <Link href="/" className="text-sm font-semibold text-brand underline">
          На главную
        </Link>
      </div>
    </div>
  )
}
