import type { Role } from '@bozor/shared'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { Forbidden } from '@/components/forbidden'
import { SecondFactorNeeded } from '@/features/auth/second-factor-needed'
import { safeNext } from '@/lib/safe-next'
import { getSession } from './session'

interface Props {
  role?: Role
  // Кому страница закрыта, даже если он вошёл.
  deny?: Role
  children: ReactNode
}

export async function Guard({ role, deny, children }: Props) {
  const user = await getSession()
  if (!user) {
    const path = safeNext((await headers()).get('x-pathname'))
    redirect(`/login?next=${encodeURIComponent(path)}`)
  }
  if (role === 'admin' && !user.roles.includes('admin') && user.secondFactor) return <SecondFactorNeeded kind={user.secondFactor} />
  if ((role && !user.roles.includes(role)) || (deny && user.roles.includes(deny))) return <Forbidden />
  return children
}
