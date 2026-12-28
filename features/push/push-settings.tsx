'use client'

import { BusyButton } from '@/components/busy'
import { FormError } from '@/features/auth/auth-card'
import { secondary, surface } from '@/lib/styles'
import { useDisablePush, useEnablePush, usePushState, useTestPush } from './api'
import { PushHelp } from './push-help'

// Переключатель и проверка в профиле.
export function PushSettings() {
  const { data } = usePushState()
  const enable = useEnablePush()
  const disable = useDisablePush()
  const test = useTestPush()
  if (!data || data.state === 'unavailable') return null
  const on = data.state === 'on'
  const busy = enable.isPending || disable.isPending
  const toggle = () => {
    test.reset()
    if (data.state === 'on') disable.mutate()
    else if (data.state === 'off') enable.mutate({ permission: Notification.requestPermission(), publicKey: data.publicKey })
  }
  return (
    <section className={`${surface} mb-4 grid gap-3 p-4`}>
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 font-bold">
        Уведомления на этом устройстве
        <input
          type="checkbox"
          role="switch"
          className="size-6 shrink-0 cursor-pointer accent-brand"
          checked={on}
          disabled={busy || (data.state !== 'on' && data.state !== 'off')}
          onChange={toggle}
        />
      </label>
      {(data.state === 'denied' || data.state === 'unsupported') && <PushHelp denied={data.state === 'denied'} />}
      <FormError error={enable.error ?? disable.error ?? test.error} />
      {on && (
        <BusyButton className={`${secondary} justify-self-start`} busy={test.isPending} onClick={() => test.mutate()}>
          Проверить уведомление
        </BusyButton>
      )}
      {test.isSuccess && (
        <p role="status" className="text-sm font-semibold">
          Отправили. Уведомление должно появиться через несколько секунд.
        </p>
      )}
    </section>
  )
}
