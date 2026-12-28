'use client'

import {
  conversationSchema,
  createdSchema,
  messageSchema,
  pageSchema,
  ticketOrderSchema,
  unreadSchema,
  type TicketStatus,
} from '@bozor/shared'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { api, useMe } from '@/features/auth/api'
import { filesForm, type Files } from '@/features/orders/media'
import { chatKey } from '@/lib/query-keys'

const chatKeys = {
  list: (side: 'buyer' | 'seller') => [...chatKey, 'list', side] as const,
  tickets: (status: TicketStatus | null) => [...chatKey, 'tickets', status] as const,
  one: (id: string) => [...chatKey, 'one', id] as const,
  messages: (id: string) => [...chatKey, 'messages', id] as const,
  unread: [...chatKey, 'unread'] as const,
  orders: [...chatKey, 'orders'] as const,
}

// Новое приходит событием по сокету. Если сокет не подключился, список всё равно обновляется сам.
const FALLBACK = 20_000

const conversations = (path: string) => async (cursor: string | null) =>
  pageSchema(conversationSchema).parse(await api(`${path}${cursor ? `${path.includes('?') ? '&' : '?'}cursor=${cursor}` : ''}`))

export function useConversations(side: 'buyer' | 'seller') {
  const load = conversations(`/conversations?as=${side}`)
  return useInfiniteQuery({
    queryKey: chatKeys.list(side),
    queryFn: ({ pageParam }) => load(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    refetchInterval: FALLBACK,
  })
}

export function useTickets(status: TicketStatus | null) {
  const load = conversations(`/admin/support${status ? `?status=${status}` : ''}`)
  return useInfiniteQuery({
    queryKey: chatKeys.tickets(status),
    queryFn: ({ pageParam }) => load(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    refetchInterval: FALLBACK,
  })
}

export const useConversation = (id: string) =>
  useQuery({
    queryKey: chatKeys.one(id),
    queryFn: async () => conversationSchema.parse(await api(`/conversations/${id}`)),
    refetchInterval: FALLBACK,
  })

export const useMessages = (id: string) =>
  useInfiniteQuery({
    queryKey: chatKeys.messages(id),
    queryFn: async ({ pageParam }) =>
      pageSchema(messageSchema).parse(await api(`/conversations/${id}/messages${pageParam ? `?cursor=${pageParam}` : ''}`)),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    refetchInterval: FALLBACK,
  })

export function useUnread() {
  const signedIn = !!useMe().data
  return useQuery({
    queryKey: chatKeys.unread,
    queryFn: async () => unreadSchema.parse(await api('/conversations/unread')),
    enabled: signedIn,
    refetchInterval: 60_000,
  })
}

export const useTicketOrders = () =>
  useQuery({
    queryKey: chatKeys.orders,
    queryFn: async () => ticketOrderSchema.array().parse(await api('/conversations/orders')),
  })

// Текст и файлы одной формой, с процентами отправки.
function useForm(path: string) {
  const client = useQueryClient()
  const [percent, setPercent] = useState(0)
  const send = useMutation({
    mutationFn: async ({ data, files }: { data: { key: string; body: string }; files: Files }) => {
      setPercent(0)
      return api(path, await filesForm(data, files), undefined, setPercent)
    },
    onSettled: () => client.invalidateQueries({ queryKey: chatKey }),
  })
  return { ...send, percent: send.isPending && (send.variables.files.photos.length || send.variables.files.video) ? percent : null }
}

export const useSend = (id: string) => useForm(`/conversations/${id}/messages`)
export const useNewTicket = () => useForm('/conversations/support')

export function useOpenChat() {
  const router = useRouter()
  return useMutation({
    mutationFn: async (orderId: string) => createdSchema.parse(await api('/conversations', { orderId })),
    onSuccess: ({ id }) => router.push(`/chats/${id}`),
  })
}

export function useMarkRead(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api(`/conversations/${id}/read`, {}),
    onSuccess: () =>
      Promise.all(
        [chatKeys.unread, [...chatKey, 'list'], [...chatKey, 'tickets']].map((queryKey) => client.invalidateQueries({ queryKey })),
      ),
  })
}

export function useTicketStatus(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (status: TicketStatus) => api(`/admin/support/${id}/status`, { status }),
    onSettled: () => client.invalidateQueries({ queryKey: chatKey }),
  })
}
