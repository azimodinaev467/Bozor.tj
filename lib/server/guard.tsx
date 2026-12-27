import type { Role } from '@bozor/shared'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { Forbidden } from '@/components/forbidden'
import { safeNext } from '@/lib/safe-next'
import { getSession } from './session'

export async function Guard({ role, children }: { role?: Role; children: ReactNode }) {
  const user = await getSession()
  if (!user) {
    const path = safeNext((await headers()).get('x-pathname'))
    redirect(`/login?next=${encodeURIComponent(path)}`)
  }
  if (role && !user.roles.includes(role)) return <Forbidden />
  return children
}
