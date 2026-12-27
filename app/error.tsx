'use client'

import { primary, surface } from '@/lib/styles'

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center bg-canvas p-4 text-ink">
      <div role="alert" className={`${surface} grid w-full max-w-md gap-3 p-6`}>
        <h1 className="text-2xl font-extrabold">Не удалось загрузить страницу</h1>
        <p className="text-sm text-muted">Проверьте связь и повторите.</p>
        <button className={`${primary} justify-self-start`} onClick={reset}>
          Повторить
        </button>
      </div>
    </main>
  )
}
