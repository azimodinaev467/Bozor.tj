'use client'

import { useQueryClient } from '@tanstack/react-query'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import { progress } from '@/lib/progress'

const message = 'fixed top-3 left-1/2 z-50 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-2xl'
const box = `${message} bg-brand-dark px-4 py-3 text-sm font-semibold text-white shadow-lg`

function onConnectionChange(listener: () => void) {
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => {
    window.removeEventListener('online', listener)
    window.removeEventListener('offline', listener)
  }
}

// Куда ведёт нажатие: внутренняя ссылка или поиск. Остальное нас не касается.
function destination(event: Event) {
  const element = event.target
  if (event.type === 'submit') {
    if (!(element instanceof HTMLFormElement) || element.getAttribute('role') !== 'search') return null
    const query = new URLSearchParams([...new FormData(element)].map(([name, value]) => [name, String(value)]))
    return `${new URL(element.action).pathname}?${query}`
  }
  const link = element instanceof Element ? element.closest('a') : null
  if (!link || link.target || link.origin !== window.location.origin) return null
  return link.pathname + link.search
}

function Status() {
  const pathname = usePathname()
  const search = useSearchParams()
  const router = useRouter()
  const client = useQueryClient()
  const waiting = useSyncExternalStore(progress.subscribe, progress.snapshot, () => 'idle' as const)
  const online = useSyncExternalStore(
    onConnectionChange,
    () => navigator.onLine,
    () => true,
  )
  // Переход, который не начали из-за отсутствия сети. Помним, с какой страницы: уйдя с неё, о нём забываем.
  const [stopped, setBlocked] = useState<{ to: string; from: string } | null>(null)
  const here = search.size ? `${pathname}?${search}` : pathname
  const blocked = stopped && new URL(stopped.from, 'http://local').pathname === new URL(here, 'http://local').pathname ? stopped.to : null

  useEffect(() => progress.arrived(), [pathname, search])

  useEffect(() => {
    // Без сети Next.js открыл бы страницу ошибки браузера, поэтому переход не начинаем.
    const guard = (event: Event) => {
      if (navigator.onLine) return
      const to = destination(event)
      if (!to) return
      event.preventDefault()
      // Одной отмены мало: форма поиска Next.js её не замечает, поэтому дальше нажатие не пускаем.
      event.stopPropagation()
      setBlocked({ to, from: window.location.pathname })
    }
    window.addEventListener('click', guard, true)
    window.addEventListener('submit', guard, true)
    return () => {
      window.removeEventListener('click', guard, true)
      window.removeEventListener('submit', guard, true)
    }
  }, [])

  const retry = () => {
    if (!navigator.onLine) return
    if (blocked) router.push(blocked)
    else void client.refetchQueries({ type: 'active' })
    setBlocked(null)
  }

  return (
    <>
      {waiting === 'page' && (
        <div
          role="progressbar"
          aria-label="Загрузка страницы"
          className="appear-late pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px]"
        >
          <div className="grow-bar h-full bg-brand" />
        </div>
      )}
      {!online || blocked ? (
        <div role="alert" className={box}>
          {online ? 'Интернет появился.' : 'Нет интернета. Проверьте связь.'}
          <button className="min-h-11 shrink-0 cursor-pointer rounded-xl bg-surface px-3 text-ink" onClick={retry}>
            Повторить
          </button>
        </div>
      ) : (
        waiting !== 'idle' && (
          <p role="status" className={`${box} appear-slow`}>
            Медленный интернет, подождите
          </p>
        )
      )}
    </>
  )
}

export function NetworkStatus() {
  return (
    <Suspense>
      <Status />
    </Suspense>
  )
}
