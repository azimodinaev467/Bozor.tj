import type { Complaint, ComplaintInput, DecisionInput } from '@bozor/shared'
import type { Request } from 'express'
import type pg from 'pg'
import { withTransaction } from '../../db/pool'
import { AppError, NotFoundError } from '../../errors/app-error'
import type { RateLimiter } from '../../http/rate-limit'
import { attachmentsSql, toMedia, type MediaStorage, type SavedMedia, type StoredMedia } from '../uploads/media'
import { notify, type OrdersRepository } from './orders.repository'

const PAGE = 20
const toCents = (value: string | number) => Math.round(Number(value) * 100)
const money = (cents: number) => (cents / 100).toFixed(2)
const wrongState = (message: string) => new AppError(409, 'WRONG_STATE', message)

export function createComplaintsService(deps: {
  pool: pg.Pool
  orders: OrdersRepository
  media: MediaStorage
  limiter: RateLimiter
  refunds: () => Promise<void>
}) {
  const { pool, media } = deps

  // Жалоба покупателя: выплата по заказу замораживается, пока администратор не решит.
  async function insert(
    userId: string,
    orderId: string,
    complaint: { kind: 'not_received' | 'problem'; itemId: string | null; reason: string },
    files: StoredMedia[],
  ) {
    const order = await deps.orders.ofBuyer(userId, orderId)
    if (!order) throw new NotFoundError()
    await withTransaction(pool, async (client) => {
      // На той же строке ждёт отметка выплаты: деньги не уйдут, пока жалоба сохраняется.
      await client.query('SELECT 1 FROM shops WHERE id = $1 FOR NO KEY UPDATE', [order.shopId])
      const sale = await client.query<{ open: boolean }>(
        `SELECT l.available_at > clock_timestamp() AS open FROM orders o JOIN ledger_entries l ON l.order_id = o.id AND l.type = 'sale'
         WHERE o.id = $1 AND o.status = 'delivered'`,
        [order.id],
      )
      if (!sale.rows[0]) throw wrongState('Жалобу можно подать после получения заказа')
      if (!sale.rows[0].open) throw wrongState('Срок жалобы по этому заказу закончился')
      if (complaint.itemId && !order.items.some((item) => item.id === complaint.itemId)) throw new NotFoundError()
      const report = await client.query<{ id: string }>(
        `INSERT INTO reports (author_id, order_id, kind, order_item_id, reason) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT DO NOTHING RETURNING id`,
        [userId, order.id, complaint.kind, complaint.itemId, complaint.reason],
      )
      const reportId = report.rows[0]?.id
      if (!reportId) throw wrongState('Жалоба по этому заказу уже отправлена')
      for (const file of files)
        await client.query('INSERT INTO attachments (report_id, file, kind, size, uploaded_by) VALUES ($1, $2, $3, $4, $5)', [
          reportId,
          file.file,
          file.kind,
          file.size,
          userId,
        ])
      await client.query(
        "INSERT INTO audit_log (actor_id, action, entity, entity_id, details) VALUES ($1, 'order.disputed', 'order', $2, $3)",
        [userId, order.id, { kind: complaint.kind }],
      )
      await notify(client, order.ownerId, 'order.disputed', order)
    })
  }

  return {
    // Проверка до приёма файлов: заказ должен быть свой.
    async canAttach(userId: string, orderId: string): Promise<void> {
      if (!(await deps.orders.ofBuyer(userId, orderId))) throw new NotFoundError()
    },

    async notReceived(userId: string, orderId: string): Promise<void> {
      await insert(userId, orderId, { kind: 'not_received', itemId: null, reason: 'Покупатель не получил заказ' }, [])
    },

    // Жалоба на товар: без фото или видео администратору нечего проверять.
    async problem(userId: string, orderId: string, input: ComplaintInput, req: Request): Promise<void> {
      await deps.limiter.consume(`complaint:${userId}`, 20, 60 * 60)
      if (!(await deps.orders.ofBuyer(userId, orderId))) throw new NotFoundError()
      if (!media.count(req)) throw new AppError(422, 'NO_PROOF', 'Приложите фото или видео')
      const files = await media.save(req)
      try {
        await insert(userId, orderId, { kind: 'problem', ...input }, files)
      } catch (error) {
        await media.remove(files)
        throw error
      }
    },

    async list(cursor?: string): Promise<{ items: Complaint[]; nextCursor: string | null }> {
      type Row = Omit<Complaint, 'createdAt' | 'delivered' | 'total' | 'base' | 'files' | 'refundAmount'> & {
        createdAt: Date
        total: string
        base: string
        files: SavedMedia[] | null
        refundAmount: string | null
        delivered: { name: string; phone: string; at: string; byAdmin: boolean } | null
      }
      const { rows } = await pool.query<Row>(
        `SELECT c.id, c.status, c.kind, c.reason, i.title AS item, COALESCE(i.price * i.qty, o.subtotal) AS base,
                (SELECT cv.id FROM conversations cv WHERE cv.order_id = o.id AND cv.type = 'shop'
                    AND EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = cv.id)) AS "conversationId",
                c.refund_amount AS "refundAmount", c.decision_note AS note, ${attachmentsSql('report_id', 'c.id')} AS files,
                c.created_at AS "createdAt", o.id AS "orderId", o.subtotal + o.delivery_price AS total,
                s.id AS "shopId", s.name AS "shopName", s.phone AS "shopPhone", s.status = 'blocked' AS "shopBlocked",
                (SELECT count(*)::int FROM reports x JOIN orders y ON y.id = x.order_id WHERE y.shop_id = s.id) AS "shopComplaints",
                b.name AS "buyerName", b.phone AS "buyerPhone",
                (SELECT json_build_object('name', u.name, 'phone', u.phone, 'at', a.created_at,
                                          'byAdmin', a.action = 'order.delivered_by_admin')
                   FROM audit_log a JOIN users u ON u.id = a.actor_id
                  WHERE a.entity = 'order' AND a.entity_id = o.id::text
                    AND (a.action = 'order.delivered_by_admin' OR (a.action = 'order.qr_scanned' AND a.details->>'result' = 'delivered'))
                  ORDER BY a.id DESC LIMIT 1) AS delivered,
                (SELECT count(*)::int FROM audit_log a WHERE a.entity = 'order' AND a.entity_id = o.id::text
                    AND a.action = 'order.qr_scanned' AND a.details->>'result' <> 'delivered') AS "rejectedScans"
           FROM reports c JOIN orders o ON o.id = c.order_id JOIN shops s ON s.id = o.shop_id JOIN users b ON b.id = c.author_id
           LEFT JOIN order_items i ON i.id = c.order_item_id
          WHERE $1::bigint IS NULL OR c.id < $1 ORDER BY c.id DESC LIMIT $2`,
        [cursor ?? null, PAGE + 1],
      )
      const items = rows.slice(0, PAGE).map((row): Complaint => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
        total: Number(row.total),
        base: Number(row.base),
        files: toMedia(row.files),
        refundAmount: row.refundAmount === null ? null : Number(row.refundAmount),
        delivered: row.delivered && { ...row.delivered, at: new Date(row.delivered.at).toISOString() },
      }))
      return { items, nextCursor: rows.length > PAGE ? (items.at(-1)?.id ?? null) : null }
    },

    // Решение принимается один раз. Возврат вычитается из денег продавца за этот заказ.
    async decide(adminId: string, complaintId: string, input: DecisionInput): Promise<void> {
      await withTransaction(pool, async (client) => {
        const { rows } = await client.query<{
          status: string
          orderId: string
          checkoutId: string
          shopId: string
          shopName: string
          ownerId: string
          buyerId: string
          total: string
          base: string
        }>(
          `SELECT c.status, o.id AS "orderId", o.checkout_id AS "checkoutId", s.id AS "shopId", s.name AS "shopName",
                  s.owner_id AS "ownerId", o.buyer_id AS "buyerId", o.subtotal + o.delivery_price AS total,
                  COALESCE(i.price * i.qty, o.subtotal) AS base
             FROM reports c JOIN orders o ON o.id = c.order_id JOIN shops s ON s.id = o.shop_id
             LEFT JOIN order_items i ON i.id = c.order_item_id
            WHERE c.id = $1 FOR UPDATE OF c`,
          [complaintId],
        )
        const found = rows[0]
        if (!found) throw new NotFoundError()
        if (found.status !== 'open') throw wrongState('Решение по этой жалобе уже принято')
        if (adminId === found.ownerId || adminId === found.buyerId)
          throw new AppError(403, 'OWN_SHOP', 'Жалобу по своему заказу должен решать другой администратор')

        const cents =
          input.decision === 'reject'
            ? 0
            : input.decision === 'full'
              ? toCents(found.total)
              : Math.round((toCents(found.base) * (input.percent ?? 0)) / 100)
        if (input.decision !== 'reject' && cents <= 0) throw wrongState('Сумма возврата получается нулевой')

        if (cents) {
          const refund = await client.query(
            `INSERT INTO refunds (payment_id, order_id, amount, reason)
             SELECT p.id, $2, $3, 'Решение по жалобе' FROM payments p WHERE p.checkout_id = $1 AND p.status = 'succeeded'`,
            [found.checkoutId, found.orderId, money(cents)],
          )
          if (!refund.rowCount) throw wrongState('У заказа нет оплаты, возвращать нечего')
          await client.query(
            `INSERT INTO ledger_entries (shop_id, order_id, type, amount, available_at)
             SELECT $1, $2, 'refund', $3, COALESCE((SELECT available_at FROM ledger_entries WHERE order_id = $2 AND type = 'sale'), now())`,
            [found.shopId, found.orderId, money(-cents)],
          )
        }
        await client.query(
          `UPDATE reports SET status = $2, refund_amount = $3, decision_note = $4, decided_by = $5, decided_at = now() WHERE id = $1`,
          [complaintId, cents ? 'resolved' : 'rejected', cents ? money(cents) : null, input.note, adminId],
        )
        await client.query(
          "INSERT INTO audit_log (actor_id, action, entity, entity_id, details) VALUES ($1, 'complaint.decided', 'complaint', $2, $3)",
          [adminId, complaintId, { ...input, amount: cents / 100, orderId: found.orderId }],
        )
        const order = { id: found.orderId, shopName: found.shopName }
        await notify(
          client,
          found.buyerId,
          'complaint.decided',
          order,
          cents ? `Возвращаем ${money(cents)} смн. ${input.note}` : `В возврате отказано. ${input.note}`,
        )
        await notify(
          client,
          found.ownerId,
          'complaint.closed',
          order,
          cents
            ? `Покупателю возвращаем ${money(cents)} смн, эта сумма вычтена из выплаты. ${input.note}`
            : `Жалоба отклонена, выплата разморожена. ${input.note}`,
        )
      })
      await deps.refunds()
    },
  }
}
export type ComplaintsService = ReturnType<typeof createComplaintsService>
