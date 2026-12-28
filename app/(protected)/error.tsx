'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { BusyButton } from '@/components/busy'
import { primary, surface } from '@/lib/styles'

export default function ErrorPage({ reset }: { reset: () => void }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  // Одного reset мало: страницу с сервера надо запросить заново.
  const retry = () =>
    startTransition(() => {
      router.refresh()
      reset()
    })
  return (
    <div className="grid min-h-screen place-items-center bg-canvas p-4 text-ink">
      <div role="alert" className={`${surface} grid w-full max-w-md justify-items-start gap-3 p-6`}>
        <h1 className="text-2xl font-extrabold">Не удалось загрузить</h1>
        <p className="text-sm text-muted">Сервер не отвечает. Проверьте связь и попробуйте ещё раз.</p>
        <BusyButton className={primary} busy={pending} onClick={retry}>
          Повторить
        </BusyButton>
      </div>
    </div>
  )
}
