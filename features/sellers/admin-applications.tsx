'use client'

import type { AdminApplication, ApplicationStatus } from '@bozor/shared'
import { rejectSchema } from '@bozor/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { BusyButton } from '@/components/busy'
import { Empty, LoadError, Loading } from '@/components/query-state'
import { FormError } from '@/features/auth/auth-card'
import { field, primary, secondary, surface } from '@/lib/styles'
import { useAdminApplications, useReview } from './api'
import { ShopDetails } from './shop-details'

const TABS: [ApplicationStatus, string][] = [
  ['pending', 'На проверке'],
  ['approved', 'Одобренные'],
  ['rejected', 'Отклонённые'],
]

function Card({ application }: { application: AdminApplication }) {
  const review = useReview()
  const [rejecting, setRejecting] = useState(false)
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(rejectSchema), defaultValues: { reason: '' } })
  return (
    <article className={`${surface} grid gap-4 p-5`}>
      <p className="text-sm text-muted">
        Заявка № {application.id} · {new Date(application.createdAt).toLocaleDateString('ru-RU')} · {application.applicant.name}, +
        {application.applicant.phone}
      </p>
      <ShopDetails shop={{ ...application, name: application.shopName }} />
      {application.rejectReason && <p className="text-sm break-words text-danger">Причина отказа: {application.rejectReason}</p>}
      {application.status === 'pending' &&
        (rejecting ? (
          <form noValidate className="grid gap-2" onSubmit={handleSubmit(({ reason }) => review.mutate({ id: application.id, reason }))}>
            <label className="grid gap-1 text-sm font-semibold">
              Причина отказа
              <textarea rows={3} className={`${field} py-2`} {...register('reason')} />
              {formState.errors.reason && <span className="font-normal text-danger">{formState.errors.reason.message}</span>}
            </label>
            <div className="flex flex-wrap gap-2">
              <BusyButton className={primary} busy={review.isPending}>
                Отклонить заявку
              </BusyButton>
              <button type="button" className={secondary} onClick={() => setRejecting(false)}>
                Отмена
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2">
            <BusyButton className={primary} busy={review.isPending} onClick={() => review.mutate({ id: application.id })}>
              Одобрить
            </BusyButton>
            <button className={secondary} disabled={review.isPending} onClick={() => setRejecting(true)}>
              Отклонить
            </button>
          </div>
        ))}
      <FormError error={review.error} retry={() => review.variables && review.mutate(review.variables)} />
    </article>
  )
}

export function AdminApplications() {
  const [status, setStatus] = useState<ApplicationStatus>('pending')
  const list = useAdminApplications(status)
  const items = list.data?.pages.flatMap((page) => page.items) ?? []
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        {TABS.map(([value, label]) => (
          <button
            key={value}
            aria-pressed={status === value}
            className={status === value ? primary : secondary}
            onClick={() => setStatus(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <LoadError error={list.error} retry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <Empty>Заявок нет</Empty>
      ) : (
        items.map((application) => <Card key={application.id} application={application} />)
      )}
      {list.hasNextPage && (
        <BusyButton className={secondary} busy={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          Показать ещё
        </BusyButton>
      )}
    </div>
  )
}
