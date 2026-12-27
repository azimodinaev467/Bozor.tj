import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { getSession } from '@/lib/server/session'

export default async function GuestLayout({ children }: { children: ReactNode }) {
  // Если API не отвечает, форму всё равно показываем: ошибку увидят при отправке.
  const user = await getSession().catch(() => null)
  if (user) redirect('/')
  return children
}
