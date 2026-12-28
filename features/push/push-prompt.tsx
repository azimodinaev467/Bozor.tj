'use client'

import { useState } from 'react'
import { BusyButton } from '@/components/busy'
import { FormError } from '@/features/auth/auth-card'
import { primary, secondary } from '@/lib/styles'
import { useEnablePush, type PushState } from './api'
import { PushHelp } from './push-help'

// «Включить» и, если браузер не даёт, инструкция. Системный запрос появляется только после нажатия.
export function PushPrompt({ state, onLater }: { state: PushState; onLater?: () => void }) {
  const enable = useEnablePush()
  const [help, setHelp] = useState(false)
  const turnOn = () => {
    if (state.state !== 'off') return setHelp(true)
    enable.mutate(
      { permission: Notification.requestPermission(), publicKey: state.publicKey },
      // Отказались в системном окне: сразу объясняем, как это поправить.
      { onSuccess: () => setHelp(Notification.permission === 'denied') },
    )
  }
  return (
    <div className="grid gap-3">
      <p className="font-bold">Включите уведомления, чтобы не пропустить заказ</p>
      {help && <PushHelp denied={state.state === 'denied'} />}
      <FormError error={enable.error} />
      <div className="flex flex-wrap gap-2">
        <BusyButton className={primary} busy={enable.isPending} onClick={turnOn}>
          Включить
        </BusyButton>
        {onLater && (
          <button type="button" className={secondary} onClick={onLater}>
            Позже
          </button>
        )}
      </div>
    </div>
  )
}
