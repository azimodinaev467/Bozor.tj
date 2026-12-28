'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { meQuery } from '@/features/auth/api'

type Notify = (text: string, retry?: () => void) => void

const NoticeContext = createContext<Notify>(() => {})

export function NoticeProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<{ text: string; retry?: () => void } | null>(null)
  useEffect(() => {
    if (!notice) return
    // С кнопкой «Повторить» сообщение держим дольше, чтобы успеть нажать.
    const id = setTimeout(() => setNotice(null), notice.retry ? 10_000 : 3000)
    return () => clearTimeout(id)
  }, [notice])
  const [show] = useState<Notify>(() => (text: string, retry?: () => void) => setNotice({ text, retry }))
  return (
    <NoticeContext.Provider value={show}>
      {children}
      {notice && (
        <div
          role="status"
          className="fixed right-4 bottom-24 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 max-w-[calc(100%-2rem)] rounded-2xl bg-brand-dark px-4 py-3 text-sm font-semibold text-white shadow-lg lg:bottom-5"
        >
          {notice.text}
          {notice.retry && (
            <button
              className="min-h-11 cursor-pointer rounded-xl bg-surface px-3 text-ink"
              onClick={() => {
                setNotice(null)
                notice.retry?.()
              }}
            >
              Повторить
            </button>
          )}
        </div>
      )}
    </NoticeContext.Provider>
  )
}

export const useNotify = () => useContext(NoticeContext)

// Действие покупателя: гостя отправляет на вход и потом возвращает на эту же страницу.
// Это только удобство, настоящая проверка — в API.
export function useBuyerAction() {
  const client = useQueryClient()
  const router = useRouter()
  const notify = useNotify()
  return async function act(run: () => void): Promise<void> {
    // Уже известный пользователь берётся из кэша: ни запроса, ни ожидания.
    const user = await client.ensureQueryData(meQuery).catch(() => undefined)
    if (user === undefined) return notify('Нет связи с сервером', () => void act(run))
    if (user) return run()
    const next = `${window.location.pathname}${window.location.search}`
    router.push(`/login?next=${encodeURIComponent(next)}`)
  }
}

export const SOON = { chat: 'Чат с продавцом скоро заработает' }
