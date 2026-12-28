'use client'

import { surface } from '@/lib/styles'
import { usePushState } from './api'
import { PushPrompt } from './push-prompt'

// Напоминание внутри страницы: после оплаты и в кабинете продавца.
export function PushReminder() {
  const { data } = usePushState()
  if (!data || data.state === 'on' || data.state === 'unavailable') return null
  return (
    <aside aria-label="Уведомления" className={`${surface} p-4`}>
      <PushPrompt state={data} />
    </aside>
  )
}
