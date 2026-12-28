'use client'

import { ticketStatusNames, ticketStatusSchema, type TicketStatus } from '@bozor/shared'
import { useState } from 'react'
import { BusyButton } from '@/components/busy'
import { FormError } from '@/features/auth/auth-card'
import { primary, secondary } from '@/lib/styles'
import { useConversation, useTickets, useTicketStatus } from './api'
import { ChatList } from './chat-list'
import { Thread } from './thread'

export function AdminSupport() {
  const [status, setStatus] = useState<TicketStatus | null>(null)
  const [opened, setOpened] = useState<string>()
  const list = useTickets(status)
  if (opened) return <Ticket id={opened} back={() => setOpened(undefined)} />
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Статус обращения">
        {[null, ...ticketStatusSchema.options].map((value) => (
          <button
            key={value ?? 'all'}
            type="button"
            aria-pressed={status === value}
            className={status === value ? primary : secondary}
            onClick={() => setStatus(value)}
          >
            {value ? ticketStatusNames[value] : 'Все'}
          </button>
        ))}
      </div>
      <ChatList query={list} empty="Обращений нет." open={setOpened} />
    </div>
  )
}

function Ticket({ id, back }: { id: string; back: () => void }) {
  const chat = useConversation(id).data
  const change = useTicketStatus(id)
  return (
    <div className="grid gap-3">
      <button type="button" className={`${secondary} justify-self-start`} onClick={back}>
        ← Все обращения
      </button>
      {chat?.status && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Изменить статус">
          {ticketStatusSchema.options
            .filter((value) => value !== chat.status)
            .map((value) => (
              <BusyButton
                key={value}
                className={secondary}
                busy={change.isPending && change.variables === value}
                onClick={() => change.mutate(value)}
              >
                {value === 'closed' ? 'Закрыть' : value === 'in_progress' ? 'Взять в работу' : 'Вернуть в новые'}
              </BusyButton>
            ))}
        </div>
      )}
      <FormError error={change.error} />
      <Thread id={id} />
    </div>
  )
}
