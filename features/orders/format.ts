import type { DeliveryType, OrderStatus } from '@bozor/shared'

export const STATUS: Record<OrderStatus, string> = {
  awaiting_payment: 'Ждёт оплаты',
  paid: 'Оплачен, ждёт магазин',
  processing: 'Подтверждён магазином',
  shipped: 'В пути',
  delivered: 'Доставлен и получен',
  cancelled: 'Отменён',
  refunded: 'Отменён, возврат денег',
}

export const DELIVERY: Record<DeliveryType, string> = { delivery: 'Доставка', pickup: 'Самовывоз' }

export const when = (value: string) => new Date(value).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })

export const statusText = (order: { status: OrderStatus; refunded?: boolean; disputed?: boolean }) => {
  if (order.disputed) return 'Жалоба: заказ не получен'
  return order.status === 'refunded' && order.refunded ? 'Отменён, деньги возвращены' : STATUS[order.status]
}
