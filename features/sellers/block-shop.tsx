'use client'

import { useState } from 'react'
import { BusyButton } from '@/components/busy'
import { FormError } from '@/features/auth/auth-card'
import { primary, secondary } from '@/lib/styles'
import { useBlockShop } from './api'

export function BlockShop({ shopId, name, blocked }: { shopId: string; name: string; blocked: boolean }) {
  const block = useBlockShop(shopId)
  const [asking, setAsking] = useState(false)
  if (!asking)
    return (
      <button type="button" className={secondary} onClick={() => setAsking(true)}>
        {blocked ? 'Разблокировать' : 'Заблокировать'}
      </button>
    )
  return (
    <div className="grid w-full gap-2">
      <p className="text-sm font-bold break-words">
        {blocked
          ? `Разблокировать «${name}»? Товары снова увидят покупатели.`
          : `Заблокировать «${name}»? Товары скроются, магазин не сможет принимать и доставлять заказы.`}
      </p>
      <FormError error={block.error} />
      <BusyButton className={primary} busy={block.isPending} onClick={() => block.mutate(!blocked, { onSuccess: () => setAsking(false) })}>
        {blocked ? 'Да, разблокировать' : 'Да, заблокировать'}
      </BusyButton>
      <button type="button" className={secondary} onClick={() => setAsking(false)}>
        Назад
      </button>
    </div>
  )
}
