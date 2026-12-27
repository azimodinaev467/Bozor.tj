'use client'

import Link from 'next/link'
import { LoadError, Loading } from '@/components/query-state'
import { useMe } from '@/features/auth/api'
import { primary, surface } from '@/lib/styles'
import { useMyApplication } from './api'
import { ApplicationForm } from './application-form'
import { ShopDetails } from './shop-details'

function Status() {
  const me = useMe()
  const application = useMyApplication()
  if (me.isPending || application.isPending) return <Loading />
  if (me.isError) return <LoadError error={me.error} retry={() => me.refetch()} />
  if (application.isError) return <LoadError error={application.error} retry={() => application.refetch()} />

  const current = application.data
  if (me.data?.roles.includes('seller'))
    return (
      <div className={`${surface} grid gap-4 p-5`}>
        <p className="font-bold">У вас есть магазин.</p>
        <Link href="/seller" className={primary}>
          Открыть кабинет продавца
        </Link>
      </div>
    )
  if (current?.status === 'pending')
    return (
      <div className={`${surface} grid gap-4 p-5`}>
        <div>
          <p className="font-bold text-accent">Заявка на проверке</p>
          <p className="text-sm text-muted">Когда админ ответит, придёт уведомление.</p>
        </div>
        <ShopDetails shop={{ ...current, name: current.shopName }} />
      </div>
    )
  return (
    <>
      {current?.status === 'rejected' && (
        <div role="status" className={`${surface} mb-4 p-5`}>
          <p className="font-bold text-danger">Заявка отклонена</p>
          <p className="text-sm break-words">Причина: {current.rejectReason}</p>
          <p className="mt-1 text-sm text-muted">Исправьте и отправьте снова.</p>
        </div>
      )}
      <ApplicationForm previous={current} phone={me.data?.phone ?? ''} />
    </>
  )
}

export function BecomeSeller() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-xl bg-canvas p-4 text-ink sm:py-8">
      <Link href="/profile" className="text-sm font-semibold text-accent underline">
        ← Профиль
      </Link>
      <h1 className="mt-3 mb-4 text-3xl font-extrabold tracking-tight">Открыть магазин</h1>
      <Status />
    </main>
  )
}
