import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { meKey } from '@/lib/query-keys'
import { getSession } from '@/lib/server/session'

// Это не защита (она в каждой странице): только передаёт браузеру уже известного пользователя,
// чтобы тот не запрашивал /auth/me повторно.
export default async function Layout({ children }: { children: ReactNode }) {
  const user = await getSession()
  const client = new QueryClient()
  if (user) client.setQueryData(meKey, user)
  return <HydrationBoundary state={dehydrate(client)}>{children}</HydrationBoundary>
}
