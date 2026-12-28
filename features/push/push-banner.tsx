'use client'

import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { surface } from '@/lib/styles'
import { usePushState } from './api'
import { PushPrompt } from './push-prompt'

const LATER = 'push-later'
// Здесь напоминание или переключатель уже стоят внутри страницы, а при оформлении плашка мешала бы кнопке.
const HIDDEN = ['/pay/', '/orders/', '/chats/']
const HIDDEN_EXACT = ['/profile', '/checkout']

// Плашка при каждом новом заходе, пока уведомления не включены.
export function PushBanner() {
  const { data } = usePushState()
  const pathname = usePathname()
  const [later, setLater] = useState(() => typeof window !== 'undefined' && sessionStorage.getItem(LATER) === '1')
  if (!data || data.state === 'on' || data.state === 'unavailable' || later) return null
  if (HIDDEN_EXACT.includes(pathname) || HIDDEN.some((prefix) => pathname.startsWith(prefix))) return null
  return (
    <aside
      aria-label="Уведомления"
      className={`${surface} fixed inset-x-3 bottom-24 z-10 max-h-[60vh] overflow-y-auto p-4 text-ink lg:right-5 lg:bottom-5 lg:left-auto lg:w-96`}
    >
      <PushPrompt
        state={data}
        onLater={() => {
          sessionStorage.setItem(LATER, '1')
          setLater(true)
        }}
      />
    </aside>
  )
}
