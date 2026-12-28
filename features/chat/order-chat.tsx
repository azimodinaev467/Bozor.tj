'use client'

import { BusyButton } from '@/components/busy'
import { Icon } from '@/components/icon'
import { FormError } from '@/features/auth/auth-card'
import { secondary } from '@/lib/styles'
import { useOpenChat } from './api'

export function OrderChat({ orderId, label }: { orderId: string; label: string }) {
  const open = useOpenChat()
  return (
    <div className="grid justify-items-start gap-2">
      <BusyButton className={secondary} busy={open.isPending || open.isSuccess} onClick={() => open.mutate(orderId)}>
        <Icon name="chat" size={18} />
        {label}
      </BusyButton>
      <FormError error={open.error} retry={() => open.mutate(orderId)} />
    </div>
  )
}
