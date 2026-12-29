'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { AdminSessionWatch } from '@/features/auth/admin-session'
import { ChatRealtime } from '@/features/chat/realtime'

const noRetryStatuses = [401, 403, 404]

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          // Без сети запрос не откладывается молча, а сразу заканчивается понятной ошибкой.
          mutations: { networkMode: 'always' },
          queries: {
            networkMode: 'always',
            refetchOnReconnect: true,
            staleTime: 30_000,
            retry: (failures, error) => !('status' in error && noRetryStatuses.includes(Number(error.status))) && failures < 2,
          },
        },
      }),
  )
  return (
    <QueryClientProvider client={client}>
      {children}
      <ChatRealtime />
      <AdminSessionWatch />
    </QueryClientProvider>
  )
}
