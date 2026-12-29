import { UNPAID_PER_DAY } from '@bozor/shared'
import type pg from 'pg'
import { AppError } from '../../errors/app-error'
import type { Line } from './orders.repository'

// Пока заказ не оплачен, товар недоступен другим. Эти пределы не дают держать его впустую.
export const HOLD = {
  // Аккаунт без оплаченных заказов: штук одного товара и доля остатка (но не меньше minShare).
  newQty: 10,
  share: 0.5,
  minShare: 3,
  // Аккаунт, который платил.
  trustedQty: 50,
  // Все новые аккаунты с одного адреса вместе.
  addressShare: 0.7,
  addressMinShare: 6,
  addressPerDay: 30,
  // Часто не платит: столько брошенных заказов за неделю и вдвое больше, чем оплаченных за месяц.
  abandonedPerWeek: 10,
}

const tooMany = (message: string) => new AppError(429, 'TOO_MANY_UNPAID', message)

export async function assertMayHold(client: pg.ClientBase, userId: string, ip: string, lines: Line[]) {
  const { rows } = await client.query<{
    paid: number
    unpaidDay: number
    abandonedWeek: number
    abandonedMonth: number
    paidMonth: number
  }>(
    `SELECT count(*) FILTER (WHERE status = 'paid')::int AS paid,
            count(*) FILTER (WHERE status IN ('pending', 'expired') AND created_at > now() - interval '24 hours')::int AS "unpaidDay",
            count(*) FILTER (WHERE status = 'expired' AND created_at > now() - interval '7 days')::int AS "abandonedWeek",
            count(*) FILTER (WHERE status = 'expired' AND created_at > now() - interval '30 days')::int AS "abandonedMonth",
            count(*) FILTER (WHERE status = 'paid' AND created_at > now() - interval '30 days')::int AS "paidMonth"
     FROM checkouts WHERE user_id = $1`,
    [userId],
  )
  const past = rows[0] as (typeof rows)[number]
  const oftenAbandons = past.abandonedWeek >= HOLD.abandonedPerWeek && past.abandonedWeek > 2 * past.paidMonth
  if (past.unpaidDay >= (oftenAbandons ? 1 : UNPAID_PER_DAY))
    throw tooMany(
      oftenAbandons
        ? 'Вы часто не оплачиваете заказы, поэтому сейчас доступно одно оформление в сутки'
        : 'Слишком много неоплаченных заказов за сутки. Попробуйте завтра',
    )

  const trusted = past.paid > 0 && past.abandonedMonth <= past.paid + 2
  for (const line of lines) {
    const limit = trusted
      ? HOLD.trustedQty
      : Math.min(HOLD.newQty, line.stock === null ? HOLD.newQty : Math.max(HOLD.minShare, Math.ceil(line.stock * HOLD.share)))
    if (line.qty > limit)
      throw new AppError(
        422,
        'HOLD_LIMIT',
        `«${line.title}»: за один заказ можно не больше ${limit} шт.${trusted ? '' : ' После первой оплаты предел станет выше'}`,
      )
  }
  // Тех, кто платил, соседи по сети (общий адрес у мобильного оператора) не ограничивают.
  if (trusted) return

  // Очередь по адресу: два аккаунта одновременно не должны оба пройти проверку.
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`checkout:${ip}`])
  const day = await client.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM checkouts
     WHERE ip = $1 AND status IN ('pending', 'expired') AND created_at > now() - interval '24 hours'`,
    [ip],
  )
  if ((day.rows[0]?.count ?? 0) >= HOLD.addressPerDay)
    throw tooMany('С вашей сети сегодня слишком много неоплаченных заказов. Попробуйте позже')

  const held = await client.query<{ productId: string; qty: number }>(
    `SELECT i.product_id AS "productId", sum(i.qty)::int AS qty
     FROM checkouts c JOIN orders o ON o.checkout_id = c.id JOIN order_items i ON i.order_id = o.id
     WHERE c.ip = $1 AND c.status = 'pending' AND c.stock_released_at IS NULL AND c.user_id <> $2
     GROUP BY i.product_id`,
    [ip, userId],
  )
  for (const line of lines) {
    const others = held.rows.find((row) => row.productId === line.productId)?.qty ?? 0
    if (!others || line.stock === null) continue
    const limit = Math.max(HOLD.addressMinShare, Math.ceil((line.stock + others) * HOLD.addressShare))
    if (others + line.qty > limit) throw tooMany(`«${line.title}»: с вашей сети уже ждут оплаты такие заказы. Попробуйте через 15 минут`)
  }
}
