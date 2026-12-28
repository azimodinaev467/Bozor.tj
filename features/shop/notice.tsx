'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { meQuery } from '@/features/auth/api'

const NoticeContext = createContext<(text: string) => void>(() => {})

export function NoticeProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), 3000)
    return () => clearTimeout(id)
  }, [notice])
  return (
    <NoticeContext.Provider value={setNotice}>
      {children}
      {notice && (
        <div
          role="status"
          className="fixed right-4 bottom-24 z-20 max-w-[calc(100%-2rem)] rounded-2xl bg-brand-dark px-4 py-3 text-sm font-semibold text-white shadow-lg lg:bottom-5"
        >
          {notice}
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
  return async (run: () => void) => {
    // Уже известный пользователь берётся из кэша: ни запроса, ни ожидания.
    const user = await client.ensureQueryData(meQuery).catch(() => undefined)
    if (user === undefined) return notify('Нет связи с сервером')
    if (user) return run()
    const next = `${window.location.pathname}${window.location.search}`
    router.push(`/login?next=${encodeURIComponent(next)}`)
  }
}

export const SOON = { chat: 'Чат с продавцом скоро заработает' }
