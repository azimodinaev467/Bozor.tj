'use client'

import { useUnread } from './api'

export function Count({ value, className = '' }: { value: number; className?: string }) {
  if (!value) return null
  return (
    <span
      className={`inline-grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] leading-none font-bold text-white ${className}`}
    >
      <span className="sr-only">Непрочитанных: </span>
      {value > 99 ? '99+' : value}
    </span>
  )
}

export function UnreadBadge({ side, className }: { side: 'buyer' | 'seller' | 'staff' | 'mine'; className?: string }) {
  const unread = useUnread().data
  if (!unread) return null
  // «mine» — всё, что ждёт человека вне админки: покупки, поддержка и продажи.
  return <Count value={side === 'mine' ? unread.buyer + unread.seller : unread[side]} className={className} />
}
