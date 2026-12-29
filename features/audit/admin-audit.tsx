'use client'

import { auditEntrySchema, pageSchema, type AuditEntry } from '@bozor/shared'
import { useInfiniteQuery } from '@tanstack/react-query'
import { BusyButton } from '@/components/busy'
import { Empty, LoadError, Loading } from '@/components/query-state'
import { api } from '@/features/auth/api'
import { when } from '@/features/orders/format'
import { secondary, surface } from '@/lib/styles'

const names: Record<string, string> = {
  'admin.login': 'Вход администратора',
  'admin.totp_failed': 'Неверный второй код',
  'admin.totp_enabled_by_cli': 'Включён второй код (на сервере)',
  'admin.totp_disabled_by_cli': 'Выключен второй код (на сервере)',
  'admin.backup_codes_by_cli': 'Новые запасные коды (на сервере)',
  'admin.granted_by_cli': 'Выдана роль администратора (на сервере)',
  'application.approved': 'Заявка продавца одобрена',
  'application.rejected': 'Заявка продавца отклонена',
  'shop.blocked': 'Магазин заблокирован',
  'shop.unblocked': 'Магазин разблокирован',
  'subscription.granted': 'Подписка включена',
  'subscription.cancelled': 'Подписка выключена',
  'order.disputed': 'Жалоба покупателя на заказ',
  'order.qr_scanned': 'Сканирование QR покупателя',
  'order.delivered_by_admin': 'Доставка отмечена администратором',
  'complaint.decided': 'Решение по жалобе',
  'review.hidden': 'Отзыв скрыт',
  'review.shown': 'Отзыв возвращён',
  'payout.paid': 'Отмечена выплата магазину',
  'settings.changed': 'Изменён срок жалобы на заказ',
  'ticket.status': 'Изменён статус обращения',
}

// Над чем действие. Для входов и настроек названия записи достаточно.
const subjects: Record<string, string> = {
  seller_application: 'Заявка',
  shop: 'Магазин',
  order: 'Заказ',
  complaint: 'Жалоба',
  review: 'Отзыв',
  ticket: 'Обращение',
}

function title({ action, entityId, details }: AuditEntry) {
  if (action !== 'admin.request') return names[action] ?? action
  const status = Number(details.status)
  return `${String(details.method)} ${entityId} — ${status < 400 ? 'выполнено' : `отказ ${status}`}`
}

export function AdminAudit() {
  const list = useInfiniteQuery({
    queryKey: ['audit'],
    queryFn: async ({ pageParam }) =>
      pageSchema(auditEntrySchema).parse(await api(`/admin/audit${pageParam ? `?cursor=${pageParam}` : ''}`)),
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
  })
  if (list.isPending) return <Loading />
  if (list.isError) return <LoadError error={list.error} retry={() => list.refetch()} />
  const items = list.data.pages.flatMap((page) => page.items)
  if (!items.length) return <Empty>Записей пока нет.</Empty>
  return (
    <div className="grid gap-2">
      {items.map((item) => (
        <article key={item.id} className={`${surface} grid gap-1 p-3 text-sm`}>
          <p className="font-bold wrap-anywhere">{title(item)}</p>
          <p className="break-words text-muted">
            {when(item.createdAt)} · {item.actor ? `${item.actor}, +${item.phone}` : 'сервер или покупатель'}
            {typeof item.details.ip === 'string' && ` · ${item.details.ip}`}
          </p>
          {subjects[item.entity] && (
            <p className="text-muted">
              {subjects[item.entity]} №{item.entityId}
            </p>
          )}
        </article>
      ))}
      {list.hasNextPage && (
        <BusyButton className={secondary} busy={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          Показать ещё
        </BusyButton>
      )}
    </div>
  )
}
