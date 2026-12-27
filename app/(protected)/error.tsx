'use client'

import { primary, surface } from '@/lib/styles'

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="grid min-h-screen place-items-center bg-canvas p-4 text-ink">
      <div role="alert" className={`${surface} grid w-full max-w-md justify-items-start gap-3 p-6`}>
        <h1 className="text-2xl font-extrabold">Не удалось загрузить</h1>
        <p className="text-sm text-muted">Сервер не отвечает. Проверьте связь и попробуйте ещё раз.</p>
        <button className={primary} onClick={reset}>
          Повторить
        </button>
      </div>
    </div>
  )
}
